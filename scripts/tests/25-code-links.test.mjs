import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { definitionAt, nameAt } from '../../web/src/lib/code-links.ts';

const xml = `<report>
<scalar-parameter name="p_id" id="9"/>
<style name="Title" id="4"/>
<oda-data-set extensionID="x" name="Orders (all)" id="7">
<property name="name">TOTAL</property>
</oda-data-set>
<table id="20"><property name="dataSet">Orders (all)</property>
<property name="name">TOTAL</property>
<label id="21"><property name="style">Title</property></label>
<method name="onCreate"><![CDATA[params["p_id"].value; row["TOTAL"]; row["NONE"]]]></method>
</table></report>`;
const at = (text, from = 0) => xml.indexOf(text, from) + 1;
const found = (offset) => {
  const span = definitionAt(xml, offset);
  return span && [xml.slice(span.start, span.end), xml.slice(0, span.start).split('\n').length];
};

describe('From a name in the XML to its definition', () => {
  test('a style, a data set and a parameter', () => {
    assert.deepEqual(found(at('Title</')), ['Title', 3]);
    assert.deepEqual(found(at('p_id"]')), ['p_id', 2]);
  });

  test('a column goes to the closest definition above', () => {
    assert.deepEqual(found(at('TOTAL"]')), ['TOTAL', 8]);
  });

  test('an unknown name, code or an empty spot has none', () => {
    assert.equal(found(at('NONE')), null);
    assert.equal(found(at('.value;') + 2), null);
    assert.equal(nameAt('<a></a>', 3), null);
  });

  test('a name with signs is read as it is', () => {
    assert.equal(definitionAt('<style name="a.b"/><x>a.b</x><style name="aXb"/>', 23)?.start, 13);
  });
});
