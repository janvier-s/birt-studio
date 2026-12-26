// The notes beside the code: mistakes in words, names after closing tags, colours, words to spell.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { colorsIn, endLabels, wordsIn, xmlMistake } from '../../web/src/lib/code-hints.ts';
import { unknownNamesInScript, unknownNamesInXml } from '../../web/src/lib/script-names.ts';
import { CODE_HINT_TEXT, scriptMistakeText, xmlMistakeText } from '../../web/src/lib/code-hint-text.ts';

const at = (text, m) => m && [m.kind, text.slice(m.offset, m.offset + 4)];
const reports = [];
const samples = path.resolve(import.meta.dirname, '../../../../54-eclipse');
try {
  for (const file of readdirSync(samples, { recursive: true })) if (file.endsWith('.rptdesign') && !file.includes('node_modules') && reports.length < 40) reports.push(path.join(samples, file));
} catch {
  // Not on this computer
}

describe('Notes beside the code', () => {
  test('the first mistake of an XML is found and explained', () => {
    for (const [text, expected] of [
      ['<a><b></a>', ['crossed', '</a>']], ['<a/></b>', ['unopened', '</b>']], ['<a>\n<b>\n</b>', ['unclosed', '<a>\n']], ['<a>x & y</a>', ['ampersand', '& y<']],
      ['<a>1 < 2</a>', ['lessThan', '< 2<']], ['<a><b c="1></b></a>', ['badTag', '<b c']], ['<a t="x & y"/>', ['ampersand', '& y"']], ['<a/><b/>', ['second', '<b/>']],
    ]) assert.deepEqual(at(text, xmlMistake(text)), expected, text);
    for (const good of ['<?xml version="1.0"?>\n<!-- <x> & -->\n<a b=">" c=\'"\'>&amp;&#13;&#xA0;<![CDATA[ a && b < c ]]><d/></a>', '<design:a xmlns:design="u"/>']) assert.equal(xmlMistake(good), null, good);
    const crossed = '<a>\n<b>\n</a>';
    assert.equal(xmlMistakeText(xmlMistake(crossed), CODE_HINT_TEXT.fr), '</a> ferme une balise qui n’est pas la dernière ouverte : <b>, ligne 2, n’est pas encore fermée.');
    for (const lang of ['fr', 'en']) for (const text of ['<a><b></a>', '<a>&</a>', '<a>']) assert.doesNotMatch(xmlMistakeText(xmlMistake(text), CODE_HINT_TEXT[lang]), /\{|undefined/);
  });

  test('the messages about scripts are in the language of the app', () => {
    assert.equal(scriptMistakeText('1005', "')' expected.", CODE_HINT_TEXT.fr), 'Il manque « ) » ici.');
    assert.equal(scriptMistakeText('1005', "')' expected.", CODE_HINT_TEXT.en), '“)” is missing here.');
    assert.equal(scriptMistakeText('99999', 'Something', CODE_HINT_TEXT.fr), 'Le script n’est pas correct ici.');
  });

  test('a long block has its name after its closing tag', () => {
    const body = '\n'.repeat(9);
    const xml = `<report><table name="Lignes" id="4">${body}<cell id="9">${body}</cell><cell>${body}</cell></table><label name="x" id="5"></label></report>`;
    assert.deepEqual(endLabels(xml).map(({ offset, label }) => [xml.slice(0, offset).match(/<[^<]*$/)[0], label]), [['</cell>', 'id 9'], ['</table>', 'Lignes']]);
    assert.deepEqual(endLabels(`<a name="n">${body}</b>`), []);
  });

  test('colours are found, numbers and words are not', () => {
    const found = (text) => colorsIn(text).map((c) => [text.slice(c.start, c.end), ...c.rgb]);
    assert.deepEqual(found('<property name="color">#FF0080</property>'), [['#FF0080', 255, 0, 128]]);
    assert.deepEqual(found('<property name="backgroundColor">red</property> style="color: #0f0"'), [['red', 255, 0, 0], ['#0f0', 0, 255, 0]]);
    assert.deepEqual(found('this.getStyle().color = "RGB(1, 2,300)";'), [['RGB(1, 2,300)', 1, 2, 255]]);
    for (const none of ['&#123456;', '#1234567', 'red', '#100', 'color = row["red"]', 'color = getColor()', '#,##0.00', 'color = red.value']) assert.deepEqual(found(none), [], none);
  });

  test('only the words of sentences are spelled, at their right place', () => {
    const xml = `<x><text-property name="displayName">Faute</text-property><text-property name="text">Bonjour l’ami PRODUCTNAME orderDate A4 le&#13;monde caf&eacute;</text-property>
      <text-property name="content"><![CDATA[<b class="gras">Total</b> <VALUE-OF>row["montant"]</VALUE-OF> grand-mère www.exemple.fr]]></text-property></x>`;
    const words = wordsIn(xml);
    assert.deepEqual(words.map((w) => w.word), ['Bonjour', 'l’ami', 'monde', 'Total', 'grand-mère']);
    for (const w of words) assert.equal(xml.slice(w.start, w.end), w.word);
  });

  test('a name that no script defines is found, at its place in the XML', () => {
    const names = (xml) => unknownNamesInXml(xml).map((u) => (assert.equal(xml.slice(u.start, u.end), u.name), u.name));
    const method = (code) => `<method name="onCreate"><![CDATA[${code}]]></method>`;
    assert.deepEqual(names(method('if (a != null &amp;&amp; tota > 1) x = 2;') + method('a = 1;')), ['tota']);
    assert.deepEqual(names(`<expression name="valueExpr" type="javascript">row["A"] &lt; prixx</expression><expression type="constant">Bonjour</expression>`), ['prixx']);
    assert.deepEqual(names('<text-property name="content"><![CDATA[<b>Total</b> <VALUE-OF>row["a"] + tva</VALUE-OF>]]></text-property>'), ['tva']);
    for (const fine of [
      'function f(p, q = 1) { var { u, v: [w] } = p; return u + w + q; } f(1);', 'try { y = 1 } catch (e) { y = e }', 'for (k in params) y = k;', 'typeof later == "undefined"',
      'importPackage(Packages.java.util); var l = new ArrayList();', 'importClass(Packages.java.io.File); new File("x");', 'var o = { cle: 1 }; o.autre; suite: for (;;) break suite;',
      'reportContext.getParameterValue("x"); BirtStr.trim(row["a"]); this.name; Total.sum(1);', 'return row["a"];',
    ]) assert.deepEqual(names(method(fine)), [], fine);
    assert.deepEqual(names(method('zz + 1;') + '<list-property name="libraries"><structure/></list-property>'), [], 'a library may define it');
    assert.deepEqual(names(method('zz + 1;') + method('var (')), [], 'the script with a mistake may define it');
    assert.deepEqual(unknownNamesInScript('a + b', method('a = 1;')).map((u) => [u.name, u.start]), [['b', 4]]);
  });

  test('real reports: no mistake, and quickly', { skip: !reports.length }, () => {
    for (const file of reports) {
      const xml = readFileSync(file, 'utf8');
      const start = performance.now();
      assert.equal(xmlMistake(xml), null, file);
      endLabels(xml);
      colorsIn(xml);
      for (const w of wordsIn(xml)) assert.equal(xml.slice(w.start, w.end), w.word);
      assert.ok(performance.now() - start < 1000, file);
    }
  });
});
