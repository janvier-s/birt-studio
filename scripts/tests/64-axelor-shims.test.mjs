// What Axelor adds to its reports at run time: the language of the user, the pictures of its file store, its translations.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startTestStack } from './_harness.mjs';

const design = (more = '') => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <parameters>
        <scalar-parameter name="Locale" id="2"><property name="valueType">static</property><property name="dataType">string</property><property name="isRequired">false</property><property name="controlType">text-box</property></scalar-parameter>
        ${more}
    </parameters>
    <page-setup><simple-master-page name="Page" id="3"/></page-setup>
    <body>
        <text id="4"><property name="contentType">html</property><text-property name="content"><![CDATA[langue <VALUE-OF>params["__locale"].value.substring(0, 2)</VALUE-OF> fin, <VALUE-OF>Packages.com.axelor.i18n.I18n.get('Invoice.title')</VALUE-OF>]]></text-property></text>
        <image id="5"><property name="height">1in</property><property name="width">2in</property><property name="source">expr</property><expression name="valueExpr" type="javascript">""</expression>
            <method name="onCreate"><![CDATA[this.data = com.axelor.report.tool.ImageTool.getImageBytes(12, true);]]></method></image>
    </body>
</report>`;

describe('What Axelor adds to its reports', () => {
  let stack;
  let dir;
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-axelor-')));
    stack = await startTestStack({ daemonPort: 4276, bridgePort: 4277 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  async function render(xml, params = {}, format = 'HTML') {
    const file = path.join(dir, 'axelor.rptdesign');
    writeFileSync(file, xml);
    assert.equal((await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } })).status, 200);
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format, params } });
    const body = Buffer.from(await res.arrayBuffer());
    assert.equal(res.status, 200, body.toString().slice(0, 400));
    return { body, text: body.toString(), errors: decodeURIComponent(res.headers.get('x-render-errors') ?? '') };
  }

  test('a report runs without a question or an error, in French unless told otherwise', async () => {
    const first = await render(design());
    assert.equal(first.errors, '');
    assert.match(first.text, /langue fr fin, Invoice\.title/);
    assert.match((await render(design(), { Locale: 'en_GB' })).text, /langue en fin/);
  });

  test('the picture is a grey box, in the page and in the PDF', async () => {
    assert.match((await render(design())).text, /<img[^>]+src="data:image\/png;base64,/);
    const pdf = await render(design(), {}, 'PDF');
    assert.equal(pdf.errors, '');
    assert.ok(pdf.body.includes('/Subtype/Image'));
  });

  test('a report that declares the language itself keeps its own value', async () => {
    const own = '<scalar-parameter name="__locale" id="6"><property name="valueType">static</property><property name="dataType">string</property><simple-property-list name="defaultValue"><value type="constant">de_DE</value></simple-property-list><property name="controlType">text-box</property></scalar-parameter>';
    assert.match((await render(design(own))).text, /langue de fin/);
  });
});
