import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ROOT_DIR, startTestStack } from './_harness.mjs';
import { filesBeside, withoutSecrets } from '../../server/template-secrets.mjs';
import { OUR_TEMPLATES } from '../../server/templates.mjs';
import { TEMPLATE_TEXT } from '../../web/src/lib/template-text.ts';

const oda = (name, inside) => `<oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="${name}" id="4">${inside}</oda-data-source>`;

describe('A template holds no password', () => {
  const cases = {
    'a connection': oda('Base', '<property name="odaUser">lea</property><property name="odaPassword">s3cret</property>'),
    'a connection written by BIRT': oda('Base', '<encrypted-property name="odaPassword" encryptionID="base64">s3cret</encrypted-property>'),
    'an address': oda('Base', '<property name="odaURL">jdbc:mysql://h/db?user=lea&amp;password=s3cret&amp;useSSL=true</property>'),
    'an address with a user': oda('Base', '<property name="odaURL">jdbc:postgresql://lea:s3cret@h:5432/db</property>'),
    'an Oracle address': oda('Base', '<property name="odaURL">jdbc:oracle:thin:lea/s3cret@h:1521:x</property>'),
    'a property of the driver': oda('Base', '<list-property name="privateDriverProperties"><ex-property><name>odaPassword</name><value>s3cret</value></ex-property><ex-property><name>other</name><value>kept</value></ex-property></list-property>'),
    'a bound property': oda('Base', '<list-property name="propertyBindings"><structure><property name="name">odaPassword</property><property name="id">4</property><expression name="value" type="javascript">"s3cret"</expression></structure></list-property>'),
    'a script of the connection': oda('Base', '<method name="beforeOpen"><![CDATA[extensionProperties.odaPassword = "s3cret";]]></method>'),
    'another script': '<method name="initialize"><![CDATA[props.put("password", "s3cret"); db.setPassword(\'s3cret\'); params["password"] = "s3cret";]]></method>',
    'a parameter': '<scalar-parameter name="motDePasse" id="9"><simple-property-list name="defaultValue"><value type="constant">s3cret</value></simple-property-list></scalar-parameter>',
    'a hidden parameter': '<scalar-parameter name="code" id="9"><property name="concealValue">true</property><simple-property-list name="defaultValue"><value type="constant">s3cret</value></simple-property-list></scalar-parameter>',
  };
  for (const [name, xml] of Object.entries(cases)) {
    test(name, () => {
      const got = withoutSecrets(`<report>${xml}<label id="7"/></report>`);
      assert.ok(!got.xml.includes('s3cret'), got.xml);
      assert.equal(got.found.length, 1);
      assert.match(got.xml, /<label id="7"\/><\/report>$/);
      assert.deepEqual(withoutSecrets(got.xml).found, [], 'nothing left to find');
    });
  }
  test('the rest is not touched, and the connection is named', () => {
    const plain = oda('Base', '<property name="odaURL">jdbc:mysql://h/db</property><property name="odaUser">lea</property>') + '<label id="7"><text-property name="text">Mot de passe : à demander</text-property></label><scalar-parameter name="annee" id="9"><simple-property-list name="defaultValue"><value type="constant">2026</value></simple-property-list></scalar-parameter>';
    assert.deepEqual(withoutSecrets(plain), { xml: plain, found: [] });
    assert.deepEqual(withoutSecrets(cases['a connection']).found, ['Base']);
    assert.match(withoutSecrets(cases['a property of the driver']).xml, /<name>other<\/name><value>kept/);
    assert.match(withoutSecrets(cases['an address']).xml, /password=&amp;useSSL=true/);
  });
  test('the files read from beside the report are named', () => {
    const xml = '<list-property name="libraries"><structure><property name="fileName">lib/commun.rptlibrary</property></structure></list-property><image id="3"><property name="source">file</property><expression name="uri" type="javascript">"logo.png"</expression></image><image id="4"><property name="source">url</property><expression name="uri">"https://x/y.png"</expression></image>';
    assert.deepEqual(filesBeside(xml), ['lib/commun.rptlibrary', 'logo.png']);
  });
});

test('each template has its file, its picture and its texts, without any address or Java', () => {
  for (const id of OUR_TEMPLATES) {
    const xml = readFileSync(path.join(ROOT_DIR, 'server/templates', `${id}.rptdesign`), 'utf8');
    assert.ok(existsSync(path.join(ROOT_DIR, 'server/templates', `${id}.webp`)), id);
    for (const lang of ['fr', 'en']) assert.ok(TEMPLATE_TEXT[lang].ours[id]?.name && TEMPLATE_TEXT[lang].ours[id].about, `${id} in ${lang}`);
    assert.doesNotMatch(xml, /oda-data-source|jdbc:|Packages\.|importClass|java\./, id);
    assert.deepEqual(withoutSecrets(xml).found, []);
  }
});

describe('In the app', () => {
  let stack;
  const dir = mkdtempSync(path.join(os.tmpdir(), 'birt-templates-'));
  before(async () => { stack = await startTestStack({ daemonPort: 4354, bridgePort: 4355 }); });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  const call = async (route, json) => {
    const res = await stack.bridgeFetch(route, json && { method: 'POST', json });
    return { status: res.status, ...(await res.json()) };
  };

  test('each one opens and gives a PDF, without a question and without a database', async () => {
    for (const id of OUR_TEMPLATES) {
      const made = await call('/api/templates/create', { id, file: path.join(dir, `${id}.rptdesign`) });
      assert.equal(made.path, path.join(dir, `${id}.rptdesign`), JSON.stringify(made));
      assert.equal((await call('/api/open', { path: made.path })).status, 200, id);
      const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'PDF' } });
      const pdf = Buffer.from(await res.arrayBuffer());
      assert.equal(res.status, 200, `${id}: ${pdf.subarray(0, 300)}`);
      assert.equal(res.headers.get('x-render-errors') || '', '', id);
      assert.match(pdf.subarray(0, 5).toString(), /%PDF-/);
      const html = await (await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML' } })).text();
      if (id === 'facture') assert.match(html, /3\s?538,32/);
      const picture = await stack.bridgeFetch(`/api/templates/picture/${id}`);
      assert.equal(picture.headers.get('content-type'), 'image/webp');
    }
  });
  test('a new report never replaces a file, and needs a real folder', async () => {
    const taken = path.join(dir, 'taken.rptdesign');
    writeFileSync(taken, 'mine');
    assert.equal((await call('/api/templates/create', { id: 'vide', file: taken })).code, 'TEMPLATE_EXISTS');
    assert.equal(readFileSync(taken, 'utf8'), 'mine');
    assert.equal((await call('/api/templates/create', { id: 'vide', file: path.join(dir, 'none', 'a.rptdesign') })).code, 'TEMPLATE_FOLDER');
    for (const file of ['a.rptdesign', path.join(dir, 'a.sh'), undefined]) assert.equal((await call('/api/templates/create', { id: 'vide', file })).code, 'TEMPLATE_PLACE');
    for (const id of ['../index', 'none', '']) assert.equal((await call('/api/templates/create', { id, file: path.join(dir, 'b.rptdesign') })).code, 'TEMPLATE_UNKNOWN');
  });
  test('the open report becomes a template of the user, without its password', async () => {
    const file = path.join(dir, 'base.rptdesign');
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?><report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1"><property name="units">mm</property><data-sources>${oda('Base', '<property name="odaDriverClass">x.Y</property><property name="odaURL">jdbc:x:y</property><property name="odaUser">lea</property><encrypted-property name="odaPassword" encryptionID="base64">czNjcmV0</encrypted-property>')}</data-sources><page-setup><simple-master-page name="Page" id="2"/></page-setup><body><label id="7"><text-property name="text">Bonjour</text-property></label></body></report>`);
    await call('/api/open', { path: file });
    assert.deepEqual((await call('/api/templates/check')).secrets, ['Base']);
    const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    assert.equal((await call('/api/templates/save', { name: 'x', picture: 'data:image/svg+xml;base64,PHN2Zz4=' })).code, 'TEMPLATE_PICTURE');
    assert.equal((await call('/api/templates/save', { name: ' ' })).code, 'TEMPLATE_NAME');
    const saved = await call('/api/templates/save', { name: ' Mon  modèle ', description: 'À moi', picture: `data:image/png;base64,${pixel}` });
    assert.deepEqual(saved.removed, ['Base']);
    const [mine] = saved.own;
    assert.deepEqual([mine.name, mine.description, mine.picture], ['Mon modèle', 'À moi', true]);
    assert.equal((await stack.bridgeFetch(`/api/templates/picture/${mine.id}`)).headers.get('content-type'), 'image/png');

    const made = await call('/api/templates/create', { id: mine.id, file: path.join(dir, 'copy.rptdesign') });
    const xml = readFileSync(made.path, 'utf8');
    assert.match(xml, /<property name="odaUser">lea</);
    assert.doesNotMatch(xml, /odaPassword|czNjcmV0|s3cret/);
    assert.match(readFileSync(file, 'utf8'), /czNjcmV0/, 'the report itself keeps it');
    assert.equal((await call('/api/open', { path: made.path })).status, 200);

    assert.equal((await call('/api/templates/remove', { id: 'facture' })).code, 'TEMPLATE_OURS');
    assert.deepEqual((await call('/api/templates/remove', { id: mine.id })).own, []);
    assert.deepEqual(readdirSync(path.join(process.env.BIRT_STUDIO_HOME, 'templates')), []);
  });
});
