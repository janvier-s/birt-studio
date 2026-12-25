// The simple text editor: nothing is lost, an untouched text comes back byte for byte, and no unclean HTML gets in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { copiedParts, describeValue, fromTree, hasFormatting, openText, saveHtml, saveTokens, toHtml, toTree } from '../../web/src/lib/rich-text.ts';

const text = (value) => ({ text: value });
const el = (tag, ...children) => ({ tag, children: children.map((c) => (typeof c === 'string' ? text(c) : c)) });
const br = () => el('br');
/** What the editor gives back when nobody touched it */
const untouched = (source) => fromTree(toTree(source.tokens));
/** Edits the tree as a browser would, then saves */
const edit = (source, change) => {
  const tree = toTree(source.tokens);
  return saveTokens(source, fromTree(change(tree) ?? tree));
};

const SIMPLE = [
  '',
  '701 Gateway Boulevard,<BR>\nSan Francisco, CA 94107<BR>\n<BR>',
  '  <p>One</p>\n\n  <P >Two</P>\n',
  'a <b>b</b> <strong><I>c</I></strong><br/>d<br />',
  '<ul>\n  <li>x</li>\n  <li>y <ol><li>z</li></ol>\n</li>\n</ul>\n',
  'R&D &amp; &eacute;t&#233; &#x20AC; &nbsp;&nbsp;x > y 🚗 "q"',
  '<b></b><p></p><li-less></li-less>'.slice(0, 14),
  'a\r\n  b\t c \n<br>\n',
  '<div>a<div></div><br></div>end',
  'Top <VALUE-OF>params["Top Count"]</VALUE-OF> / <value-of\n format="#,##0.00" x=1 >row["A"] < 2 && 3 > 1 ? "<b>&lt;" : "</p>"\n</Value-Of > <b><VALUE-OF></VALUE-OF> </b>\n',
];

describe('a text that is not touched', () => {
  test('HTML comes back byte for byte, in the editor and in the HTML view', () => {
    for (const html of SIMPLE) {
      const source = openText(html, 'html');
      assert.ok(source.tokens, html);
      assert.deepEqual(saveTokens(source, untouched(source)), { text: html, contentType: 'html' });
      assert.equal(toHtml(source, untouched(source)), html);
      assert.equal(source.lead + source.tokens.map((t) => t.raw).join('') + source.trail, html);
    }
  });

  test('plain text comes back byte for byte, with its own type', () => {
    for (const type of ['auto', 'plain', null, undefined, '']) {
      for (const plain of ['', 'a', 'a\n', '\n\na  b\t c \r\n\r\n', '<b>x</b> & <VALUE-OF>1</VALUE-OF> &amp;', 'été 🚗\n']) {
        const source = openText(plain, type);
        assert.deepEqual(saveTokens(source, untouched(source)), { text: plain, contentType: type });
        const shown = toHtml(source, untouched(source));
        assert.deepEqual(saveHtml(source, shown, shown, untouched(source)), { text: plain, contentType: type });
      }
    }
  });
});

describe('what the editor cannot show goes to the HTML view, unchanged', () => {
  const cases = [
    ['<VALUE-OF>row["A"]', 'birt'], ['<value-of/>1', 'birt'], ['a</value-of>', 'birt'], ['<VALUE-OF>"</value-of>"</VALUE-OF>', 'birt'],
    ['<VALUE-OF>"<VALUE-OF>"</VALUE-OF>', 'birt'], ['<VIEWTIME-VALUE-OF>1</VIEWTIME-VALUE-OF>', 'birt'], ['<value-ofx>1</value-ofx>', 'tag'],
    ['<H5><VALUE-OF>row["A"]</VALUE-OF></H5>', 'style'], ['<ul><VALUE-OF>1</VALUE-OF></ul>', 'structure'], ['<VALUE-OF>1</VALUE-OF><img src="x">', 'image'],
    ['<IMAGE type="embedded" name="x"/>', 'birt'],
    ['<b style="color:red">x</b>', 'style'], ['<font color="red">x</font>', 'style'], ['<style>b{}</style>', 'style'], ['<h5>x</h5>', 'style'],
    ['<table><tr><td>x</td></tr></table>', 'table'], ['<script>alert(1)</script>', 'script'], ['<iframe src="x"></iframe>', 'script'],
    ['<img src="http://example.invalid/x.png">', 'image'], ['<a href="x">y</a>', 'link'], ['<hr>', 'tag'], ['<svg onload=x>', 'tag'],
    ['<b onclick="x()">x</b>', 'attribute'], ['<br clear="all">', 'attribute'], ['<p/onclick=x>y</p>', 'attribute'], ['<ul type="a"><li>x</li></ul>', 'attribute'],
    ['a <!-- note --> b', 'comment'], ['<![CDATA[x]]>', 'comment'], ['&unknown;', 'character'], ['&copy 2026', 'character'], ['a < b', 'character'],
    ['a&#10;b', 'character'], ['a&#0;b', 'character'], ['a&#150;b', 'character'], ['\u0007', 'character'],
    ['<b>x', 'structure'], ['x</b>', 'structure'], ['<b><i>x</b></i>', 'structure'], ['<p>a<p>b', 'structure'], ['<b><p>x</p></b>', 'structure'],
    ['<ul>x</ul>', 'structure'], ['<li>x</li>', 'structure'], ['<b/>x', 'structure'], ['<b', 'structure'], ['<ul><br></ul>', 'structure'], ['<html>x</html>', 'structure'],
  ];
  for (const [html, kind] of cases) {
    test(html, () => {
      const source = openText(html, 'html');
      assert.equal(source.tokens, null);
      assert.equal(source.refusal.kind, kind);
      assert.ok(source.refusal.what);
      assert.deepEqual(saveHtml(source, html, html, null), { text: html, contentType: 'html' });
      assert.deepEqual(saveHtml(source, `${html}!`, html, null), { text: `${html}!`, contentType: 'html' });
    });
  }

  test('an unknown type, and odd characters in a plain text, keep the type and the text', () => {
    assert.equal(openText('{\\rtf1}', 'rtf').tokens, null);
    assert.deepEqual(saveHtml(openText('{\\rtf1}', 'rtf'), '{\\rtf2}', '{\\rtf1}', null), { text: '{\\rtf2}', contentType: 'rtf' });
    assert.equal(openText('a\u0001b', 'plain').tokens, null);
  });
});

describe('how BIRT reads each type', () => {
  test('auto is HTML only when it starts with <html>', () => {
    assert.equal(openText('<b>x</b>', 'auto').kind, 'plain');
    assert.equal(openText('<b>x</b>', null).kind, 'plain');
    assert.equal(openText('<HTML><b>x</b></HTML>', 'auto').kind, 'html');
    assert.equal(openText('<html>x</html>', 'plain').kind, 'plain');
  });

  test('an auto text that starts to look like HTML is saved as plain', () => {
    assert.deepEqual(edit(openText('x', 'auto'), () => [text('<html>x')]), { text: '<html>x', contentType: 'plain' });
  });
});

describe('plain text stays plain until formatting is added', () => {
  test('typing, line breaks and special characters add no tag', () => {
    const source = openText('a\nb', 'auto');
    const saved = edit(source, () => [text('a <b> & c  d'), br(), br(), text('b'), br(), br()]);
    assert.deepEqual(saved, { text: 'a <b> & c  d\n\nb\n', contentType: 'auto' });
  });

  test('the lines of a browser (div) are lines', () => {
    const saved = edit(openText('a', 'plain'), () => [text('a'), el('div', br()), el('div', 'b'), el('div', 'c', br(), br()), text('d')]);
    assert.deepEqual(saved, { text: 'a\n\nb\nc\n\nd', contentType: 'plain' });
  });

  test('Enter at the end: the browser adds one new line more than it means', () => {
    assert.equal(edit(openText('one', 'plain'), () => [text('one'), text('\n'), text('\n'), text('')]).text, 'one\n');
    assert.equal(edit(openText('<b>one</b>', 'html'), () => [el('b', 'one\n\n')]).text, '<b>one<br></b>');
    assert.equal(edit(openText('one', 'plain'), () => [text('one'), text('\n'), text('z')]).text, 'one\nz');
  });

  test('old line ends stay where the text did not change', () => {
    assert.equal(edit(openText('a\r\nb\r\nc', 'plain'), (tree) => { tree.at(-1).text = 'c!'; }).text, 'a\r\nb\r\nc!');
  });

  test('bold turns it into HTML, and what looked like a tag stays visible text', () => {
    const saved = edit(openText('1 < 2 & <b>\n  x', 'auto'), () => [text('1 < 2 & <b>'), br(), text('  '), el('b', 'x')]);
    assert.deepEqual(saved, { text: '1 &lt; 2 &amp; &lt;b&gt;<br>&nbsp;&nbsp;<b>x</b>', contentType: 'html' });
  });

  test('a tab becomes four spaces that HTML keeps', () => {
    assert.equal(edit(openText('a\tb', 'plain'), () => [el('b', 'a\tb')]).text, '<b>a&nbsp;&nbsp;&nbsp;&nbsp;b</b>');
  });

  test('formatting added then removed leaves a plain text', () => {
    const source = openText('a  b', 'auto');
    assert.equal(hasFormatting(fromTree([el('b', 'a  b')])), true);
    assert.deepEqual(saveTokens(source, fromTree([text('a  b')])), { text: 'a  b', contentType: 'auto' });
  });

  test('the HTML view: words alone stay plain, a tag makes it HTML', () => {
    const source = openText('a  & b', 'auto');
    const shown = toHtml(source, source.tokens);
    assert.equal(shown, 'a &nbsp;&amp; b');
    assert.deepEqual(saveHtml(source, `${shown}<br>c`, shown, source.tokens), { text: 'a  & b\nc', contentType: 'auto' });
    assert.deepEqual(saveHtml(source, `<i>${shown}</i>`, shown, source.tokens), { text: `<i>${shown}</i>`, contentType: 'html' });
    assert.deepEqual(saveHtml(source, '<hr>', shown, source.tokens), { text: '<hr>', contentType: 'html' });
  });
});

describe('an edit changes only what was edited', () => {
  const address = '701 Gateway Boulevard,<BR>\nSan Francisco &eacute;, CA<BR>\n<BR>';

  test('one word changed keeps the spelling of the rest', () => {
    assert.equal(edit(openText(address, 'html'), (tree) => { tree[0].text = '702 Gateway Boulevard,'; }).text, address.replace('701', '702'));
  });

  test('bold on a word in the middle', () => {
    const saved = edit(openText(address, 'html'), (tree) => {
      tree.splice(2, 1, text('San '), el('b', 'Francisco'), text(' é, CA'));
    });
    assert.equal(saved.text, address.replace('Francisco', '<b>Francisco</b>'));
  });

  test('spaces that HTML would drop are kept', () => {
    assert.equal(edit(openText('a', 'html'), () => [text('  a   b '), br(), text('c')]).text, '&nbsp;&nbsp;a &nbsp;&nbsp;b&nbsp;<br>c');
  });

  test('typing after a bare & does not make an entity of it', () => {
    const saved = edit(openText('a & b', 'html'), () => [text('a &lt; b')]).text;
    assert.equal(openText(saved, 'html').tokens.map((t) => t.key).join(''), 'a &lt; b');
  });

  test('all the text removed gives an empty text', () => {
    assert.equal(edit(openText(address, 'html'), () => [br()]).text, '');
    assert.equal(edit(openText('a\nb', 'plain'), () => [br()]).text, '');
  });
});

describe('what a browser makes while editing', () => {
  const html = (...nodes) => toHtml(openText('', 'html'), fromTree(nodes));

  test('a list inside a paragraph, a list in a list, loose text in a list', () => {
    assert.equal(html(el('p', el('ul', el('li', 'a')))), '<div><ul><li>a</li></ul></div>');
    assert.equal(html(el('ul', el('li', 'a'), el('ul', el('li', 'b')))), '<ul><li>a<ul><li>b</li></ul></li></ul>');
    assert.equal(html(el('ul', 'a', el('b', 'c'), el('li', 'd'))), '<ul><li>a<b>c</b></li><li>d</li></ul>');
    assert.equal(html(el('li', 'a')), '<div>a</div>');
  });

  test('bold around blocks goes inside them, bold in bold is one', () => {
    assert.equal(html(el('b', 'x', el('ul', el('li', 'a', br()), el('li', el('i', 'b'))))), '<b>x</b><ul><li><b>a</b></li><li><b><i>b</i></b></li></ul>');
    assert.equal(html(el('b', 'a', el('i', el('b', 'c')))), '<b>a<i>c</i></b>');
  });

  test('tags the editor does not know leave their text only', () => {
    assert.equal(html(el('span', 'a', el('font', 'b')), el('script')), 'ab');
  });
});

describe('values calculated by BIRT', () => {
  const V = '<VALUE-OF format="0.0">row["A"] < 2 && x > 1</VALUE-OF>';
  const W = '<value-of>1</value-of>';

  test('the label is the column, or a short part of the expression', () => {
    const label = (expression) => describeValue(`<VALUE-OF>${expression}</VALUE-OF>`).label;
    assert.equal(label('row["CUSTOMERNAME"]'), 'CUSTOMERNAME');
    assert.equal(label(" dataSetRow['A b'] ;\n"), 'A b');
    assert.equal(label('params["Top Count"]'), 'Top Count');
    assert.equal(label('row["A"] + row["B"]'), 'row["A"] + row["B"]');
    assert.equal(label('new\n  Date()'), 'new Date()');
    assert.equal(label('x'.repeat(40)), `${'x'.repeat(29)}\u2026`);
    assert.equal(label(''), '\u2026');
    assert.deepEqual(describeValue(V), { expression: 'row["A"] < 2 && x > 1', label: 'row["A"] < 2 && x > 1' });
  });

  test('a value is one block, and its source never changes', () => {
    const source = openText(`a ${V} b`, 'html');
    assert.deepEqual(toTree(source.tokens), [text('a '), { value: V }, text(' b')]);
    const saved = edit(source, (tree) => [el('b', tree[1]), text(' c '), { value: W }, tree[1]]);
    assert.equal(saved.text, `<b>${V}</b> c ${W}${V}`);
  });

  test('taken out, the words around it stay', () => {
    assert.equal(edit(openText(`a ${V} b`, 'html'), () => [text('a  b')]).text, 'a &nbsp;b');
  });

  // As the BIRT engine prints them
  test('a lone space after a value: not shown when BIRT drops it, kept when typed', () => {
    for (const html of [`${W} ${W}`, `${W}\n<b>x</b>`, `<b>${W} </b>x`]) assert.doesNotMatch(JSON.stringify(toTree(openText(html, 'html').tokens)), /" "/);
    for (const html of [`<b>x</b> ${W}`, `<b>${W}</b> ${W}`, `<b>${W}</b> x`]) assert.match(JSON.stringify(toTree(openText(html, 'html').tokens)), /" x?"/);
    assert.equal(edit(openText(`${W}${W}`, 'html'), (tree) => [tree[0], text(' '), tree[1]]).text, `${W}&nbsp;${W}`);
    assert.equal(edit(openText(`${W}x`, 'html'), (tree) => [tree[0], text(' '), el('b', 'x')]).text, `${W}&nbsp;<b>x</b>`);
  });

  test('one written in the HTML view of a plain text makes it HTML; one in a plain text is only words', () => {
    const source = openText('a', 'auto');
    assert.deepEqual(saveHtml(source, `a ${W}`, 'a', source.tokens), { text: `a ${W}`, contentType: 'html' });
    assert.equal(openText(W, 'plain').tokens.length, W.length);
    assert.equal(openText(W, null).tokens.length, W.length);
  });

  test('typed words that look like a value stay words', () => {
    const saved = edit(openText('<b>x</b>', 'html'), () => [text(`=${W}`)]).text;
    assert.equal(saved, '=&lt;value-of&gt;1&lt;/value-of&gt;');
  });

  test('a copied part keeps words, values and lines', () => {
    assert.deepEqual(copiedParts([el('ul', el('li', el('b', 'a', { value: V })), el('li', 'b'))]), [text('a'), { value: V }, br(), text('b')]);
  });

  test('the end of bold is not a new line in a copied part', () => {
    assert.deepEqual(copiedParts([el('b', { value: V }), text('z')]), [{ value: V }, text('z')]);
  });

  test('a list and bold take values along', () => {
    const source = openText('', 'html');
    assert.equal(toHtml(source, fromTree([el('b', { value: W }, el('ul', { value: V }))])), `<b>${W}</b><ul><li><b>${V}</b></li></ul>`);
  });
});

test('random texts: what is written always reads back the same', () => {
  let seed = 7;
  const pick = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const words = ['a', ' ', '  ', 'b c', '&', '<', '&lt;', '\u00a0', 'é', '🚗', '\t', '>', 'lt;', '\n'];
  const inline = (depth) => Array.from({ length: pick(4) }, () => {
    const kind = pick(6);
    if (kind === 0) return br();
    if (kind === 1 && depth < 3) return el(['b', 'i', 'u', 'strong', 'em'][pick(5)], ...inline(depth + 1));
    if (kind === 2) return { value: ['<VALUE-OF>1 < 2</VALUE-OF>', '<value-of format="x">"</b>"</value-of >'][pick(2)] };
    return text(words[pick(words.length)]);
  });
  const block = (depth) => Array.from({ length: pick(4) }, () => {
    const kind = pick(7);
    if (depth < 3 && kind === 0) return el(['ul', 'ol'][pick(2)], ...Array.from({ length: 1 + pick(2) }, () => el('li', ...block(depth + 1))));
    if (depth < 3 && kind === 1) return el(['div', 'p', 'b'][pick(3)], ...block(depth + 1));
    return inline(1);
  }).flat();
  const shape = (tokens) => tokens.map((t) => (t.key === '\u00a0' ? ' ' : t.key === '\t' ? '    ' : t.key)).join('');
  let previous = openText('', 'html');
  for (let i = 0; i < 4000; i += 1) {
    const tokens = fromTree(block(0));
    // Written over the text before it, so that old spellings are reused in new places
    const saved = saveTokens(previous, tokens).text;
    const read = openText(saved, 'html');
    assert.ok(read.tokens, `${saved} ${JSON.stringify(read.refusal)}`);
    assert.equal(shape(read.tokens), shape(tokens), saved);
    // And the editor leaves it alone
    assert.equal(saveTokens(read, untouched(read)).text, saved);
    previous = i % 5 ? read : openText(SIMPLE[i % SIMPLE.length], 'html');
  }
});

test('a long text opens and saves fast', () => {
  const long = 'Un mot &eacute;crit<BR>\n'.repeat(4000);
  const start = performance.now();
  const source = openText(long, 'html');
  const saved = edit(source, (tree) => { tree[4000].text += '!'; tree[10].text += '?'; }).text;
  assert.equal(saved.length, long.length + 2);
  assert.ok(performance.now() - start < 2000, `${performance.now() - start} ms`);
});

test('the component puts no HTML text in the page, and the library asks nothing of the server', () => {
  const read = (path) => readFileSync(new URL(`../../web/src/${path}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('components/RichTextEditor.tsx'), /innerHTML|insertAdjacentHTML|DOMParser|\/api'/);
  // The one place that inserts HTML gives only what `clipHtml` made of our own copied parts
  assert.deepEqual(read('components/RichTextEditor.tsx').match(/insertHTML.*/g), ["insertHTML', clipHtml(copied.current.parts, values.current));"]);
  assert.doesNotMatch(read('lib/rich-text.ts'), /^import /m);
});
