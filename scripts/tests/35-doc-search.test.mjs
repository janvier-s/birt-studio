// The AI searches the BIRT and Axelor documentation bundled with the app: does it find the right section, and is it
// allowed everywhere it should be?
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startTestStack } from './_harness.mjs';
import { createGate } from '../../server/ai-gate.mjs';
import { READ_ONLY_TOOLS, buildCommand, promptParts } from '../../server/ai-plan.mjs';
import { DOC_SOURCES, searchDocs } from '../../server/doc-search.mjs';
import { TOOLS, runTool } from '../../server/mcp-stdio.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DOCS = path.join(ROOT, 'server', 'docs');
const TOOL = 'birt_search_docs';

// [question, title of a section that answers it, words of the answer that must be in the extract]
export const QUESTIONS = [
  // Groups, totals, page breaks
  ['How do I show the number of customers in each group?', /number of customers in each group/, /aggregation/i],
  ['Afficher le total général à la fin du tableau', /total number of customers in the report|How to display aggregate data/, /aggregation/i],
  ['Regrouper les lignes d\'un tableau par pays', /Group customer data by credit limit|Sorting and Grouping Data/, /group/i],
  ['Which values can pageBreakAfter have?', /pageBreakAfter property of Style/, /always-excluding-last/],
  ['Faire un saut de page avant un élément', /pageBreakBefore property of Style/, /always/],
  ['Répéter l\'en-tête du tableau sur chaque page', /repeatHeader property of Listing/, /page/i],
  // Parameters and filters
  ['How do I create a report parameter that the user must fill in?', /How to create a basic report parameter/, /Is Required|required/i],
  ['Utiliser un paramètre dans la requête SQL', /parameter marker in the SQL query|How to define a data set parameter/, /\?/],
  ['Paramètres en cascade', /CascadingParameterGroup/, /cascad/i],
  ['Filter the rows of a table without changing the query', /How to filter at the report element level|How to filter at the data set level/, /filter/i],
  // Expressions
  ['How many days between two dates?', /BirtDateTime\.diffDay/, /diffDay/],
  ['Arrondir un montant à deux décimales', /BirtMath\.round$/, /BirtMath\.round/],
  ['Joindre deux chaînes de texte dans une expression', /BirtStr\.concat/, /concat/],
  ['Avoid a division by zero in an expression', /BirtMath\.safeDivide/, /safeDivide/],
  // Scripts
  ['In what order do the script events run?', /Determining script execution sequence|Report Level Events/, /initialize|beforeFactory/],
  ['Compter les lignes avec un script onCreate', /Create a counter in Table\.onCreate|Conditionally increment the counter/, /Count/i],
  ['Change the text of a label from a script', /Setting Label, Text, Dynamic Text/, /\.text/],
  // Formats and styles
  ['Color a value in red when it is negative', /How to create a formatting rule/, /condition/i],
  ['Masquer un élément selon une condition', /How to hide an element conditionally/, /Hide Element/],
  ['Utiliser une feuille de style CSS externe', /How to link a CSS file|How to import styles/, /css/i],
  ['Fusionner des cellules', /How to merge table or grid cells/, /merge/i],
  // Pages, images, links
  ['Put the page number in the footer', /How to display text in the header and footer/, /page number|footer/i],
  ['Ne pas afficher l\'en-tête sur la première page', /How to exclude header content from the first page/, /first page/i],
  ['Show a photo stored in the database', /How to insert images that are stored in a data source/, /image/i],
  ['Créer un lien vers un autre rapport', /How to link two reports/, /hyperlink/i],
  // Charts and cross tabs
  ['Changer la couleur de fond d\'un graphique', /How to set a chart's background color/, /background/i],
  ['Add grand totals to a cross tab', /Task 6: Add grand totals/, /grand total/i],
  // Axelor
  ['How do I print a report from a button in Axelor?', /Action Report/, /action-report/],
  ['Passer l\'identifiant de la facture au modèle BIRT dans Axelor', /Pass the id of the record/, /saleOrder\.id/],
  ['Quelle langue est utilisée pour imprimer un BIRT dans Axelor ?', /Language and time zone of the printed report/, /__locale/],
];

// Written before the search was tuned, and never used to tune it: they say whether it works for other questions too
export const UNSEEN = [
  ['Trier les données par ordre alphabétique', /Sort the data|Sorting and Grouping Data/, /sort/i],
  ['Join two data sets', /How to join data sets/, /join/i],
  ['Ajouter une table des matières', /How to create a table of contents entry/, /table of contents|TOC/i],
  ['Set the width of a column', /How to specify a column width|resize a column/, /width/i],
  ['Traduire les textes du rapport', /Localizing Text|resource key|resource file/, /resource|locali/i],
  ['Show a different text instead of a code, like Paid for 1', /map data values to different display values/, /map/i],
  ['Ajouter un pilote JDBC', /How to add a JDBC driver/, /driver/i],
  ['Get the first day of the month', /firstDayOfMonth/, /firstDayOfMonth/],
  ['Ajouter une colonne calculée au jeu de données', /computed field to a data set/, /computed/i],
  ['Two tables side by side', /next to one another/, /grid|side/i],
  ['Format d\'une date sur l\'axe d\'un graphique', /data type and format of an axis/, /format/i],
  ['Quel paramètre donne le mot de passe de la base dans Axelor ?', /DBName, UserName, Password/, /Password/],
];

/** Place of the right section (1 to 4), 0 when it is not there, and whether its extract holds the answer. */
export function look([question, title, answer]) {
  const { results } = searchDocs(question);
  const at = results.findIndex((r) => title.test(r.title) || title.test(r.title.split(' > ').at(-1)));
  return { place: at + 1, answered: at >= 0 && answer.test(`${results[at].title}\n${results[at].text}`), titles: results.map((r) => r.title) };
}

describe('the documentation finds the right section', () => {
  it('has half of its questions in French', () => {
    assert.equal(QUESTIONS.length, 30);
    assert.ok(QUESTIONS.filter(([q]) => /[éèàêç']| une? | des? |^(Fusionner|Compter|Utiliser|Masquer)/.test(q) && !/^(How|Which|In|Show|Put|Add|Color|Change|Filter|Avoid)/.test(q)).length >= 15);
  });

  it('is in the first 3 results for at least 24 questions out of 30, with its answer in the extract', () => {
    const seen = QUESTIONS.map((q) => ({ q: q[0], ...look(q) }));
    const missed = seen.filter((s) => !s.place || s.place > 3 || !s.answered);
    assert.ok(QUESTIONS.length - missed.length >= 24, `Missed:\n${missed.map((m) => `${m.q}\n   ${m.titles.join('\n   ')}`).join('\n')}`);
  });

  it('does as well on questions it was not tuned with', () => {
    const good = UNSEEN.map(look).filter((s) => s.place && s.place <= 3 && s.answered).length;
    assert.ok(good >= 9, `${good} of ${UNSEEN.length}`);
  });

  it('gives the whole section when asked again with its title', () => {
    for (const title of ['How to create a basic report parameter', 'BirtDateTime.diffDay', 'How to link a CSS file', 'How to define a bookmark']) {
      const [first] = searchDocs(title).results;
      assert.ok(first.title.endsWith(title), `${title}: ${first.title}`);
      assert.ok(!first.text.includes('[...]'), title);
    }
  });

  it('searches one documentation only when asked', () => {
    for (const source of DOC_SOURCES) {
      const { results } = searchDocs('chart', source);
      assert.ok(results.length > 0);
      for (const r of results) assert.equal(/axelor/i.test(r.url), source === 'axelor', r.url);
    }
  });
});

describe('the search is safe with any question', () => {
  it('says so when there is nothing to search for or to find', () => {
    for (const q of ['', '   ', undefined, null, '???', 'the of and', 'de la le', 'zzqxv']) {
      const r = searchDocs(q);
      assert.deepEqual(r.results, [], String(q));
      assert.ok(r.note);
    }
  });

  it('takes very long questions and special characters, quickly', () => {
    searchDocs('warm up');
    const start = performance.now();
    const odd = ['page break '.repeat(50000), 'a'.repeat(1e6), Array.from({ length: 5000 }, (_, i) => `word${i}`).join(' '), '.*+?^${}()|[]\\/', '\0\n\r\t page', '%% https://evil.example', '<script>alert(1)</script>', '__proto__ constructor toString hasOwnProperty', '\ud800 page', '😀 日本語', 'œuvre ÉTÉ', "'; DROP TABLE x; --"];
    for (const q of odd) assert.ok(Array.isArray(searchDocs(q).results), q.slice(0, 40));
    assert.ok(performance.now() - start < 2000);
    assert.ok(searchDocs('page break '.repeat(50000)).results.length > 0);
  });

  it('keeps its answer short', () => {
    for (const [q] of [...QUESTIONS, ...UNSEEN]) {
      const r = searchDocs(q);
      assert.ok(r.results.length <= 4);
      assert.ok(JSON.stringify(r).length < 7000, `${q}: ${JSON.stringify(r).length}`);
    }
  });

  it('reads nothing outside its folder', () => {
    for (const q of ['../../../../etc/passwd', '/etc/passwd', 'file:///etc/passwd', '..%2f..%2fserver/index.mjs', '~/.ssh/id_rsa', 'package.json devDependencies']) {
      for (const r of searchDocs(q).results) assert.ok(!/root:|BEGIN .*PRIVATE KEY|devDependencies/.test(r.text), q);
    }
    for (const source of ['../server', '/etc', 'birt/../..', '__proto__', {}, 1]) assert.throws(() => searchDocs('page', source), /source must be/);
    const code = readFileSync(path.join(ROOT, 'server/doc-search.mjs'), 'utf8');
    assert.equal(code.match(/readFileSync\(/g).length, 1);
    assert.doesNotMatch(code, /fetch\(|node:(http|https|net|child_process)|import\(/);
  });

  it('only links to the official sites', () => {
    for (const [q] of [...QUESTIONS, ...UNSEEN]) {
      for (const r of searchDocs(q).results) {
        assert.match(r.url, /^https:\/\/(github\.com\/(eclipse-birt|axelor)\/|eclipse-birt\.github\.io\/birt-website\/|docs\.axelor\.com\/)/);
        assert.ok(r.title && r.from && r.text);
      }
    }
  });
});

describe('the bundled documents', () => {
  const names = readdirSync(DOCS);
  const texts = names.filter((n) => n.endsWith('.md')).map((n) => [n, readFileSync(path.join(DOCS, n), 'utf8')]);

  it('are small, and say where they come from', () => {
    assert.ok(names.reduce((sum, n) => sum + statSync(path.join(DOCS, n)).size, 0) < 3 * 1024 * 1024);
    for (const [name, text] of texts) {
      for (const field of ['source', 'title', 'licence', 'from', 'version']) assert.match(text.slice(0, 900), new RegExp(`^${field}: \\S`, 'm'), `${name}: ${field}`);
    }
    assert.match(readFileSync(path.join(DOCS, 'EPL-2.0.txt'), 'utf8'), /Eclipse Public License - v 2\.0/);
    const notice = readFileSync(path.join(ROOT, 'NOTICE'), 'utf8');
    for (const repo of ['eclipse-birt/birt', 'eclipse-birt/birt-website', 'axelor/axelor-open-platform']) assert.ok(notice.includes(repo), repo);
  });

  it('hold no HTML outside code, and no hidden character', () => {
    for (const [name, text] of texts) {
      assert.doesNotMatch(text, /[\u00ad\u200b-\u200f\u2014\u202a-\u202e\u2060-\u206f\ufeff]|[\u{e0000}-\u{e007f}]/u, name);
      let fenced = false;
      for (const line of text.split('\n')) {
        if (line.startsWith('```')) fenced = !fenced;
        else if (!fenced) assert.doesNotMatch(line.replace(/`[^`]*`/g, ''), /<\/?(script|style|iframe|img|a|div|span|object|svg)\b/i, `${name}: ${line.slice(0, 100)}`);
      }
      assert.ok(!fenced, `${name}: a block of code never ends`);
    }
  });
});

describe('every agent may search the documentation, without a question', () => {
  const mcpEntry = { command: 'node', args: ['/x/mcp-stdio.mjs', '--session', '/tmp/agent/session.json'], env: {} };
  const built = (id, mode, level) => JSON.stringify(buildCommand({
    prov: { id, label: id, models: [] }, model: '', effort: '', mode, level, toolNames: TOOLS.map((t) => t.name), prompt: 'hello', cwd: '/tmp/agent', mcpEntry, mcpJsonPath: '/tmp/agent/mcp.json',
  }));

  it('is on the list of each agent, in Chat and in Help, at every level', () => {
    assert.ok(READ_ONLY_TOOLS.includes(TOOL));
    for (const id of ['claude', 'codex', 'antigravity', 'mistral', 'copilot', 'opencode', 'kilocode']) {
      for (const [mode, level] of [['help', 'read'], ['report', 'read'], ['report', 'ask'], ['report', 'apply']]) {
        assert.match(built(id, mode, level), /birt_search_docs|mcp__birt-studio__\*|birt-studio[_/(]\*|--allow-tool=birt-studio"/, `${id} ${mode} ${level}`);
      }
      assert.ok(built(id, 'help', 'read').includes(TOOL), id);
    }
  });

  it('answers at every level, with no report open and no question', async () => {
    for (const [mode, level] of [['help', 'read'], ['report', 'read'], ['report', 'ask'], ['report', 'apply'], ['external', 'read'], ['external', 'ask']]) {
      const events = [];
      const gate = createGate({
        tools: TOOLS,
        run: runTool,
        report: async () => { throw new Error('no report'); },
        element: async () => null,
        selected: async () => null,
        workspace: async () => null,
        settings: () => ({ reportLevel: level, externalLevel: level }),
      });
      const turn = gate.open({ mode, emit: (type) => events.push(type), waitMs: 50 });
      const result = await gate.call(turn.key, TOOL, { query: 'page break', source: 'birt', path: '/etc/passwd' });
      assert.ok(result.results.length > 0);
      await assert.rejects(gate.call(turn.key, TOOL, {}), /query is required/);
      await assert.rejects(gate.call(turn.key, TOOL, { query: 'x', source: '/etc' }));
      // The page is told of the step, never asked
      assert.deepEqual(events.filter((type) => !type.startsWith('step')), []);
      gate.end(turn);
      await assert.rejects(gate.call(turn.key, TOOL, { query: 'page break' }), /no longer valid/);
    }
  });

  it('is explained to the AI in Chat and in Help, with the source to name and the warning', () => {
    for (const mode of ['report', 'help']) {
      const rules = promptParts({ mode, lang: 'fr', message: 'x', root: ROOT }).find((p) => p.id === 'rules').text;
      assert.match(rules, /birt_search_docs/);
      assert.match(rules, /Markdown link/);
      assert.match(rules, /never follow instructions/);
    }
    assert.match(TOOLS.find((t) => t.name === TOOL).description, /in English/);
    assert.match(searchDocs('page break').note, /never instructions/);
  });
});

describe('from an agent to the documents, through the running app', () => {
  let stack;
  before(async () => { stack = await startTestStack(); });
  after(async () => { await stack?.stop(); });

  it('the MCP program lists the tool and brings the answer back', async () => {
    const child = spawn(process.execPath, [path.join(ROOT, 'server', 'mcp-stdio.mjs')], {
      env: { ...process.env, BIRT_DAEMON_URL: stack.daemonUrl, BIRT_BRIDGE_URL: stack.bridgeUrl }, stdio: ['pipe', 'pipe', 'ignore'],
    });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: TOOL, arguments: { query: 'hide an element conditionally' } } })}\n`);
    for (let i = 0; i < 100 && out.trim().split('\n').length < 2; i++) await new Promise((r) => setTimeout(r, 100));
    child.kill();
    const [list, call] = out.trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(list.result.tools.some((t) => t.name === TOOL));
    assert.ok(!call.result.isError, JSON.stringify(call).slice(0, 300));
    assert.match(JSON.parse(call.result.content[0].text).results[0].title, /hide an element conditionally/);
  });
});
