#!/usr/bin/env node
// Downloads the BIRT and Axelor documentation from their official repositories, and turns it into the plain Markdown
// files of server/docs/ that the AI searches (server/doc-search.mjs). Needs git and the network. By hand, now and then:
//   node scripts/refresh-docs.mjs                     newest version of each source
//   node scripts/refresh-docs.mjs --from <folder>     folders already cloned there (birt, birt-website, aop)
// Then: node --test scripts/tests/35-doc-search.test.mjs, and read the difference before keeping it.
// What is downloaded is only read as text: never run, never followed.
import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'server', 'docs');
const MAX_TOTAL = 3 * 1024 * 1024;
const REPOS = {
  birt: { url: 'https://github.com/eclipse-birt/birt', folders: ['docs'] },
  'birt-website': { url: 'https://github.com/eclipse-birt/birt-website', folders: ['docs'] },
  aop: { url: 'https://github.com/axelor/axelor-open-platform', folders: ['documentation'] },
};

const git = (...args) => execFileSync('git', ['-c', 'core.symlinks=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

function fetchAll(folder) {
  for (const [name, repo] of Object.entries(REPOS)) {
    const dir = path.join(folder, name);
    git('clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', `${repo.url}.git`, dir);
    git('-C', dir, 'sparse-checkout', 'set', ...repo.folders);
  }
}

/** Only real files, in a stable order: a link could point outside the folder. */
function filesOf(dir, ending) {
  return readdirSync(dir).sort().flatMap((name) => {
    const file = path.join(dir, name);
    const stat = lstatSync(file);
    if (stat.isDirectory()) return filesOf(file, ending);
    return stat.isFile() && name.endsWith(ending) ? [file] : [];
  });
}

function readText(file) {
  const bytes = readFileSync(file);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

// ---- Shared cleaning ----

const ENTITIES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", copy: '©', reg: '®', trade: '™', mdash: '-', ndash: '-', hellip: '...', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', bull: '-', rarr: '>', larr: '<', le: '<=', ge: '>=', ne: '!=', times: 'x', eacute: 'é' };
const decode = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (all, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? all;
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
});
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();

/** No HTML outside code, no invisible characters, no line that looks like a mark of our own files. */
function finish(markdown) {
  let fenced = false;
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n').map((line) => {
    if (/^```/.test(line)) {
      fenced = !fenced;
      return line;
    }
    if (fenced) return line.replace(/\s+$/, '');
    return line.split(/(`[^`]*`)/).map((part, i) => (i % 2 ? part : part.replace(/<\/?[a-zA-Z!][^>]*>/g, ''))).join('').replace(/\s+$/, '');
  });
  if (fenced) lines.push('```');
  return lines.join('\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2064\u2066-\u206f\ufeff\ufffd]|[\u{e0000}-\u{e007f}]/gu, '')
    .replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ')
    .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s*\u2014\s*/g, ' - ').replace(/\u2013/g, '-').replace(/\u2026/g, '...')
    .replace(/^%%/gm, '% %')
    .replace(/\n{3,}/g, '\n\n').trim();
}

// ---- BIRT user guide (HTML made by WebWorks) ----

const CODE_CLASS = /^(cf|cfi|cfi2|co|coi|coi2|rs)_|Code/;
const BLOCKS = /^(p|div|h[1-6]|table|tr|ul|ol|li|dl|dt|dd|br|hr|blockquote|pre)$/;

function guideToMarkdown(html) {
  const body = (html.match(/<blockquote[^>]*>([\s\S]*)<\/blockquote>/i) || html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [])[1] || '';
  const clean = body.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|object|noscript)\b[\s\S]*?<\/\1\s*>/gi, '');
  const out = []; // { kind, text, depth }
  let kind = 'p';
  let depth = 0;
  let text = '';
  const flush = (next = 'p') => {
    const t = kind === 'code' ? decode(text).replace(/\s+/g, ' ').replace(/ $/, '') : oneLine(decode(text));
    if (t.trim()) out.push({ kind, text: kind === 'code' ? t.trim() : t, depth });
    text = '';
    kind = next;
  };
  for (const [, tagText, plain] of clean.matchAll(/(<(?:"[^"]*"|'[^']*'|[^>"'])*>)|([^<]+|<)/g)) {
    if (plain) {
      text += plain;
      continue;
    }
    const [, close, tag, attrs] = tagText.match(/^<(\/?)([\w:-]+)([\s\S]*)>$/) || [];
    if (!tag) continue;
    const name = tag.toLowerCase();
    if (name === 'img' && /alt="\*"/.test(attrs)) text += '\u2022';
    if (!BLOCKS.test(name)) continue;
    const cls = attrs.match(/class="([^"]*)"/)?.[1] || '';
    if (!close && /(?:NumList|Bullet)\d/.test(cls)) depth = Number(cls.match(/(?:NumList|Bullet)(\d)/)[1]) - 1;
    if (close || name === 'br') {
      if (name !== 'br' || kind !== 'code') flush();
    } else if (/^h[1-6]$/.test(name)) flush(`h${name[1]}`);
    else if (CODE_CLASS.test(cls)) flush('code');
    else if (/FigCall|Image\d?$/.test(cls)) flush('skip');
    else if (/ScanBold|RParameter/.test(cls)) flush('bold');
    else flush();
  }
  flush();
  const lines = [];
  let mark = '';
  let last = '';
  for (const { kind: k, text: t, depth: d } of out.filter((b) => b.kind !== 'skip')) {
    if (k === 'p' && /^(\d{1,2}|[a-z]|\u2022)$/.test(t)) {
      mark = t === '\u2022' ? '- ' : `${t}. `;
      continue;
    }
    if (last === 'code' && k !== 'code') lines.push('```', '');
    if (k === 'code') {
      if (last !== 'code') lines.push('```');
      lines.push(t);
    } else if (k[0] === 'h') lines.push('', `${'#'.repeat(Math.min(Number(k[1]), 4))} ${t}`, '');
    else if (k === 'bold') lines.push('', `**${t}**`);
    else if (mark) lines.push(`${'  '.repeat(d)}${mark}${t}`);
    else lines.push('', t);
    mark = '';
    last = k;
  }
  if (last === 'code') lines.push('```');
  return finish(lines.join('\n').replace(/,? as shown in Figure [\dA-Z]+-\d+/g, '').replace(/ ?\(?(see )?Figure [\dA-Z]+-\d+ shows [^.]*\.\)?/gi, ''));
}

function birtGuide(root, commit) {
  const dir = path.join(root, 'docs/org.eclipse.birt.doc/birt');
  return filesOf(dir, '.html').filter((f) => !/(toc|notices|index)\.html$/.test(f)).map((file) => ({
    url: `https://github.com/eclipse-birt/birt/blob/${commit}/docs/org.eclipse.birt.doc/birt/${path.basename(file)}`,
    text: guideToMarkdown(readText(file)),
  }));
}

// ---- BIRT Report Object Model: one page per element, one section per property that has more to say ----

const plainOf = (html) => oneLine(decode(html.replace(/<[^>]*>/g, ' '))).replace(/ ([.,;:)])/g, '$1');
const cellsOf = (html) => [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => plainOf(c[1])));

function romToMarkdown(html, name) {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '');
  const overview = clean.split(/<h1>Property Detail<\/h1>|<h1>(?:Method|Member|Slot) Detail<\/h1>/)[0];
  const summary = (title) => {
    const part = overview.match(new RegExp(`<h3>${title}</h3>([\\s\\S]*?)(?=<h[1-3]>|$)`))?.[1] || '';
    return [...part.matchAll(/<dt>([\s\S]*?)<\/dt>(?:\s*<dd>([\s\S]*?)<\/dd>)?/g)].map((m) => [plainOf(m[1]), plainOf(m[2] || '')]);
  };
  const intro = plainOf(overview.match(/<h1>[^<]*Overview<\/h1>\s*(<p[\s\S]*?<\/p>)/)?.[1] || '');
  const about = plainOf(overview.match(/<h3>Description<\/h3>([\s\S]*?)$/)?.[1] || '');
  const lines = [`# ${name}`, '', intro, '', about.slice(0, 3000), ''];
  const details = [];
  const properties = [];
  for (const [, id, block] of clean.matchAll(/<h2><a name="Property-([^"]+)">[\s\S]*?<\/h2>([\s\S]*?)(?=<h2>|<h1>|$)/g)) {
    const [head, ...rest] = block.split(/<h3>/);
    const facts = Object.fromEntries(cellsOf(rest.find((r) => r.startsWith('Details')) || '').map(([k, v]) => [k?.replace(/:$/, ''), v]));
    const choices = cellsOf(rest.find((r) => r.startsWith('Choices')) || '').slice(1).map((c) => (c[1] && c[1].toLowerCase() !== c[0]?.toLowerCase() ? `\`${c[0]}\` (${c[1]})` : `\`${c[0]}\``));
    const long = plainOf((rest.find((r) => r.startsWith('Description')) || '').replace(/^Description<\/h3>/, ''));
    const short = plainOf(head);
    const label = facts['Display Name'] && facts['Display Name'].toLowerCase() !== id.toLowerCase() ? `, "${facts['Display Name']}"` : '';
    const fact = `${facts.Type || ''}${label}${facts['Default Value'] ? `, default \`${facts['Default Value']}\`` : ''}`;
    properties.push(`- \`${id}\` (${fact})${short ? `: ${short}` : ''}`);
    const showChoices = choices.length > 0 && choices.length <= 40 && !/^(units|colors)/.test(facts.Type?.match(/\((\w+)\)/)?.[1] || '');
    if (long.length > 60 || (name.startsWith('Style') && (long || showChoices))) {
      details.push('', `## ${id} property of ${name}`, '', `${fact}. ${short}`, '', long.slice(0, 3000), showChoices ? `\nChoices: ${choices.join(', ')}.` : '');
    } else if (showChoices) properties[properties.length - 1] += `. Choices: ${choices.join(', ')}`;
  }
  const own = summary('Property Summary').length || properties.length;
  if (own) lines.push(`## Properties of ${name}`, '', ...properties, '');
  const methods = summary('Method Summary').filter(([m]) => m);
  if (methods.length) {
    lines.push(`## Script events and methods of ${name}`, '', ...methods.map(([m, d]) => `- \`${m}\`${d ? `: ${d}` : ''}`), '');
  }
  const slots = summary('Slot Summary').filter(([m]) => m);
  if (slots.length) lines.push(`## Slots of ${name}`, '', ...slots.map(([m, d]) => `- \`${m}\`${d ? `: ${d}` : ''}`), '');
  return finish([...lines, ...details].join('\n'));
}

function birtRom(root, commit) {
  const dir = path.join(root, 'docs/org.eclipse.birt.doc.isv/doc/rom');
  return ['elements', 'structs'].flatMap((kind) => filesOf(path.join(dir, kind), '.html').map((file) => {
    const id = path.basename(file, '.html');
    return {
      url: `https://github.com/eclipse-birt/birt/blob/${commit}/docs/org.eclipse.birt.doc.isv/doc/rom/${kind}/${id}.html`,
      text: romToMarkdown(readText(file), `${id} ${kind === 'elements' ? 'element' : 'structure'}`),
    };
  }));
}

// ---- BIRT website (Docusaurus Markdown) ----

const WEBSITE_SKIP = /(myTest|interactiveDoc|contributors|community|gallery|how2contribute|bibliography|documentation-overview|template-sample-database|using-php)\.md$/;

function birtWebsite(root) {
  const dir = path.join(root, 'docs');
  return filesOf(dir, '.md').filter((f) => !WEBSITE_SKIP.test(f)).map((file) => {
    const raw = readText(file);
    const front = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] || '';
    const title = front.match(/^title:\s*(.+)$/m)?.[1].replace(/^["']|["']$/g, '') || path.basename(file, '.md');
    const text = raw.replace(/^---\r?\n[\s\S]*?\r?\n---/, '')
      .replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|iframe|object|noscript)\b[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/^(import|export) .*$/gm, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
    return {
      url: `https://eclipse-birt.github.io/birt-website/docs/${path.relative(dir, file).replace(/\\/g, '/').replace(/\.md$/, '')}/`.replace(/([\w-]+)\/\1\/$/, '$1/'),
      text: finish(`# ${title.trim()}\n\n${decode(text)}`),
    };
  });
}

// ---- Axelor Open Platform (AsciiDoc) ----

const AXELOR_PARTS = ['dev-guide', 'tutorial', 'getting-started'];

function asciidocToMarkdown(text) {
  // ":name: value" at the top of a page is used as {name} below
  const own = Object.fromEntries([...text.matchAll(/^:([\w-]+): +(.+)$/gm)].map((m) => [m[1], m[2]]));
  const inline = (s) => s
    .replace(/\{([\w-]+)\}(?=\[)/g, 'https://link')
    .replace(/(?<![\\$+])\{([\w-]+)\}/g, (all, name) => own[name] ?? all)
    .replace(/image:[^\s[]+\[[^\]]*\]/g, '')
    .replace(/(?:xref|link):([^\s[]+)\[([^\]]*)\]/g, (_, target, label) => label.replace(/,.*$/, '').replace(/\^$/, '') || target)
    .replace(/(?:https?:\/\/[^\s[]+|\{url-[\w-]+\})\[([^\]]*)\]/g, (_, label) => label.replace(/\^$/, ''))
    .replace(/(?:kbd|btn|menu):(?:\w*)\[([^\]]*)\]/g, '$1')
    .replace(/<<[^,>]+,([^>]+)>>/g, '$1').replace(/<<([^>]+)>>/g, '$1')
    .replace(/\{page-component-title\}/g, 'Axelor Open Platform').replace(/\\([{$])/g, '$1')
    .replace(/`([^`]*)`/g, (_, code) => `\`${code.replace(/\+(\{[^}]*\}|[^+`]*\{[^+`]*)\+/g, '$1').replace(/^\+(.*)\+$/, '$1')}\``);
  const out = [];
  let fence = null; // delimiter of the block of code we are in
  let table = false;
  let lang = '';
  for (const line of text.split(/\r?\n/).map((l) => l.trimEnd())) {
    if (fence) {
      if (line === fence) {
        out.push('```');
        fence = null;
      } else if (!line.startsWith('include::')) out.push(line.replace(/\s*<\d+>\s*$/, '').replace(/^```/, "'''"));
      continue;
    }
    const heading = line.match(/^(={1,5}) (.+)$/);
    if (/^(-{4,}|\.{4,})$/.test(line)) {
      fence = line;
      out.push(`\`\`\`${lang}`);
      lang = '';
    } else if (/^\[source/.test(line)) lang = line.match(/^\[source,\s*([\w-]+)/)?.[1] || '';
    else if (/^(====|--|\*\*\*\*|____)$/.test(line) || /^\[.*\]$/.test(line) || /^:[\w!-]+:/.test(line) || /^(\/\/|include::|image::|toc::|ifdef|endif|ifndef)/.test(line)) out.push('');
    else if (/^\|===/.test(line)) {
      table = !table;
      out.push('');
    } else if (heading) out.push('', `${'#'.repeat(Math.min(heading[1].length, 4))} ${inline(heading[2])}`, '');
    else if (/^\.[A-Z]/.test(line)) out.push('', `**${inline(line.slice(1))}**`);
    else if (table && line.startsWith('|')) out.push(`- ${inline(line.replace(/^\|\s*/, '').replace(/\s+\|\s*/g, ': '))}`);
    else out.push(inline(line).replace(/^(\*{1,4}) /, (_, stars) => `${'  '.repeat(stars.length - 1)}- `).replace(/^\. /, '1. ').replace(/^<(\d+)> /, '($1) ').replace(/^\+$/, ''));
  }
  return finish(out.join('\n'));
}

function axelor(root, version) {
  return AXELOR_PARTS.flatMap((part) => {
    const dir = path.join(root, 'documentation/modules', part, 'pages');
    return filesOf(dir, '.adoc').filter((f) => !path.basename(f).startsWith('_')).map((file) => ({
      url: `https://docs.axelor.com/adk/${version}/${part}/${path.relative(dir, file).replace(/\\/g, '/').replace(/\.adoc$/, '.html')}`,
      text: asciidocToMarkdown(readText(file)),
    }));
  });
}

// ---- Files ----

function write(name, head, pages) {
  const kept = pages.filter((p) => p.text.length > 120);
  const text = `${Object.entries(head).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${kept.map((p) => `%% ${p.url}\n\n${p.text}\n`).join('\n')}`;
  writeFileSync(path.join(OUT, name), text);
  console.log(`${name}: ${kept.length} pages, ${Math.round(Buffer.byteLength(text) / 1024)} KB`);
  return Buffer.byteLength(text);
}

const at = process.argv.indexOf('--from');
const given = at > 0 ? path.resolve(process.argv[at + 1]) : null;
const folder = given || mkdtempSync(path.join(os.tmpdir(), 'birt-docs-'));
try {
  if (!given) fetchAll(folder);
  const dir = (name) => path.join(folder, name);
  const commit = (name) => git('-C', dir(name), 'log', '-1', '--format=%H');
  const day = (name) => git('-C', dir(name), 'log', '-1', '--format=%cs');
  const version = readText(path.join(dir('aop'), 'documentation/antora.yml')).match(/^version:\s*"?(\d+\.\d+)/m)?.[1];
  if (!version) throw new Error('The version of Axelor Open Platform was not found');
  // The licences are read again each time: a change must be seen before the text is kept
  for (const [name, expected] of [['birt', /Eclipse Public License - v 2\.0/], ['birt-website', /Eclipse Public License - v 2\.0/], ['aop', /GNU AFFERO GENERAL PUBLIC LICENSE,? Version 3/]]) {
    if (!expected.test(readText(path.join(dir(name), 'LICENSE')))) throw new Error(`The licence of ${name} has changed: read it before going on`);
  }
  const stamp = (name) => ({ version: `${day(name)}, commit ${commit(name).slice(0, 10)}`, changes: 'converted to Markdown, without pictures and navigation, some pages left out' });
  const total =
    write('birt-guide.md', { source: 'birt', title: 'Eclipse BIRT user guide', licence: 'EPL-2.0, Copyright (c) Actuate Corporation 2005-2013 and the Eclipse BIRT contributors', from: REPOS.birt.url, ...stamp('birt') }, birtGuide(dir('birt'), commit('birt')))
    + write('birt-rom.md', { source: 'birt', title: 'Eclipse BIRT Report Object Model', licence: 'EPL-2.0, Copyright (c) Actuate Corporation 2005-2009 and the Eclipse BIRT contributors', from: REPOS.birt.url, ...stamp('birt') }, birtRom(dir('birt'), commit('birt')))
    + write('birt-website.md', { source: 'birt', title: 'Eclipse BIRT website', licence: 'EPL-2.0, Copyright (c) the Eclipse BIRT contributors', from: REPOS['birt-website'].url, ...stamp('birt-website') }, birtWebsite(dir('birt-website')))
    + write('axelor-platform.md', { source: 'axelor', title: `Axelor Open Platform ${version}`, licence: 'AGPL-3.0, Copyright (c) Axelor', from: REPOS.aop.url, ...stamp('aop') }, axelor(dir('aop'), version));
  copyFileSync(path.join(dir('birt'), 'LICENSE'), path.join(OUT, 'EPL-2.0.txt'));
  console.log(`Total: ${Math.round(total / 1024)} KB`);
  if (total > MAX_TOTAL) throw new Error('More than 3 MB: leave some pages out');
} finally {
  if (!given) rmSync(folder, { recursive: true, force: true });
}
