// Where a render failed, and what Axelor sets on a render: language, time zone, word breaks, no login in the file.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { startTestStack } from './_harness.mjs';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});

const report = (body, { parameters = '', sources = '' } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<report xmlns="http://www.eclipse.org/birt/2005/design" version="3.2.23" id="1">
    <parameters>${parameters}</parameters>
    <data-sources>${sources}</data-sources>
    <page-setup><simple-master-page name="Page" id="3"/></page-setup>
    <body>${body}</body>
</report>`;
const text = (id, content) => `<text id="${id}"><property name="contentType">html</property><text-property name="content"><![CDATA[${content}]]></text-property></text>`;
const parameter = (name, id, value) => `<scalar-parameter name="${name}" id="${id}"><property name="valueType">static</property><property name="dataType">string</property><property name="isRequired">false</property>${value === undefined ? '' : `<simple-property-list name="defaultValue"><value type="constant">${value}</value></simple-property-list>`}<property name="controlType">text-box</property></scalar-parameter>`;
// What makes it an Axelor report
const AXELOR = parameter('AttachmentPath', 20);

describe('Renders: errors and Axelor', () => {
  let stack;
  let dir;
  let file;
  before(async () => {
    dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'birt-2c-')));
    file = path.join(dir, 'report.rptdesign');
    stack = await startTestStack({ daemonPort: 4600, bridgePort: 4601 });
  });
  after(async () => {
    await stack?.stop();
    rmSync(dir, { recursive: true, force: true });
  });
  async function open(xml) {
    writeFileSync(file, xml);
    const res = await stack.bridgeFetch('/api/open', { method: 'POST', json: { path: file } });
    assert.equal(res.status, 200, await res.clone().text());
    return res.json();
  }
  async function render(xml, body = {}) {
    if (xml) await open(xml);
    const res = await stack.bridgeFetch('/api/render', { method: 'POST', json: { format: 'HTML', params: {}, ...body } });
    const bytes = Buffer.from(await res.arrayBuffer());
    const list = (name) => JSON.parse(decodeURIComponent(res.headers.get(name) || '[]'));
    return { status: res.status, bytes, text: bytes.toString(), problems: list('x-render-problems'), fonts: list('x-render-missing-fonts') };
  }

  test('an error in a formula names its element, even when BIRT only knows the report', async () => {
    const { problems } = await render(report(text(10, 'ok') + text(11, '<VALUE-OF>noSuchThing(1)</VALUE-OF>')));
    assert.equal(problems.length, 1);
    assert.equal(problems[0].elementId, 11);
  });

  test('the same in French, the language of the scripts of an Axelor report', async () => {
    const { problems } = await render(report(text(10, 'ok') + text(11, '<VALUE-OF>noSuchThing(1)</VALUE-OF>') + text(12, '<VALUE-OF>params["AttachmentPath"].value.replace("a", "b")</VALUE-OF>'), { parameters: AXELOR }));
    assert.deepEqual(problems.map((p) => p.elementId).sort(), [11, 12]);
    const { explainProblem } = await import('../../web/src/lib/render-problems.ts');
    const { getMessages } = await import('../../web/src/i18n.ts');
    const said = problems.map((p) => explainProblem(p.message, getMessages('fr').renderCauses)).join('\n').replace(/[\u00a0\u202f]/g, ' ');
    assert.match(said, /« noSuchThing », qui n’existe pas/);
  });

  test('two places that could be the faulty one are both given', async () => {
    const twice = '<VALUE-OF>noSuchThing(1)</VALUE-OF>';
    const { problems } = await render(report(text(10, twice) + text(11, twice)));
    assert.deepEqual(problems[0].places, [10, 11]);
  });

  test('an error in a script gives the element, the script and the line', async () => {
    const { problems } = await render(report('<label id="12"><text-property name="text">x</text-property><method name="onRender"><![CDATA[var a = 1;\nvar b = null;\nb.split(".");]]></method></label>'));
    assert.equal(problems[0].elementId, 12);
    assert.equal(problems[0].script, 'onRender');
    assert.equal(problems[0].line, 3);
  });

  test('a render without any page also gives its problems', async () => {
    const needed = parameter('Client', 30).replace('>false<', '>true<');
    const answer = await render(report(text(10, 'ok'), { parameters: needed }));
    assert.equal(answer.status, 400);
    const { error, detail } = JSON.parse(answer.text);
    assert.match(error, /Client/);
    assert.match(detail.problems[0].message, /Client/);
  });

  const NUMBER = text(10, '<VALUE-OF format="#,##0.00">1234.5</VALUE-OF>');
  const HOUR = text(10, '<VALUE-OF format="HH:mm">new Date(1767268800000)</VALUE-OF>'); // 2026-01-01 12:00 UTC

  test('the language and the time zone of a render can be chosen', async () => {
    assert.match((await render(report(NUMBER), { locale: 'en_US' })).text, /1,234\.50/);
    assert.match((await render(null, { locale: 'de_DE' })).text, /1\.234,50/);
    assert.match((await render(report(HOUR), { timeZone: 'Asia/Tokyo' })).text, /21:00/);
    assert.match((await render(null, { timeZone: 'UTC' })).text, /12:00/);
    const wrong = await render(null, { timeZone: 'Nowhere/City' });
    assert.equal(wrong.status, 400);
    assert.match(wrong.text, /Unknown time zone: Nowhere\/City/);
  });

  test('an Axelor report follows its own language and time zone', async () => {
    const parameters = AXELOR + parameter('Locale', 21) + parameter('Timezone', 22);
    assert.match((await render(report(NUMBER, { parameters }), { params: { Locale: 'en_US' } })).text, /1,234\.50/);
    assert.match((await render(null)).text, /1[\s\u202f\u00a0]234,50/);
    assert.match((await render(report(HOUR, { parameters }), { params: { Timezone: 'Asia/Tokyo' } })).text, /21:00/);
    assert.match((await render(null, { params: { Timezone: 'Asia/Tokyo' }, timeZone: 'UTC' })).text, /12:00/);
  });

  test('a word wider than its cell is cut in an Axelor report only, as in Axelor', async () => {
    const cell = `<grid id="40"><property name="width">1in</property><column id="41"/><row id="42"><cell id="43">${text(44, 'A'.repeat(60))}</cell></row></grid>`;
    const height = async (more) => {
      const { bytes } = await render(report(cell, more), { format: 'PDF' });
      const pdf = path.join(dir, 'out.pdf');
      writeFileSync(pdf, bytes);
      return bytes.toString('latin1');
    };
    assert.notEqual((await height({ parameters: AXELOR })).length, (await height({ parameters: parameter('Other', 20) })).length);
  });

  test('a font that is not on this computer is named', async () => {
    const styled = (font) => text(10, 'x').replace('<property name="contentType">', `<property name="fontFamily">${font}</property><property name="contentType">`);
    await stack.bridgeFetch('/api/fonts');
    assert.deepEqual((await render(report(styled('"No Such Font"')), { format: 'PDF' })).fonts, ['No Such Font']);
    assert.deepEqual((await render(report(styled('sans-serif')), { format: 'PDF' })).fonts, []);
    assert.deepEqual((await render(report(styled('"No Such Font", sans-serif')), { format: 'PDF' })).fonts, []);
  });

  test('logins written in an Axelor report are found and taken out in one step, never shown', async () => {
    const source = '<oda-data-source extensionID="org.eclipse.birt.report.data.oda.jdbc" name="DB" id="50"><property name="odaDriverClass">org.postgresql.Driver</property><property name="odaURL">jdbc:postgresql://srv/prod</property><property name="odaUser">boss</property><encrypted-property name="odaPassword" encryptionID="base64">c2VjcmV0</encrypted-property></oda-data-source>';
    const parameters = AXELOR + parameter('DBName', 23, 'jdbc:postgresql://srv/prod') + parameter('UserName', 24, 'boss') + parameter('Password', 25, 'secret');
    const opened = await open(report(text(10, 'x'), { parameters, sources: source }));
    assert.deepEqual(opened.axelorLogins.map((x) => x.place).sort(), ['DBName', 'Password', 'UserName', 'odaPassword', 'odaURL', 'odaUser']);
    assert.ok(!JSON.stringify(opened.axelorLogins).includes('boss'));
    const cleaned = await (await stack.bridgeFetch('/api/axelor/clean-logins', { method: 'POST', json: {} })).json();
    assert.equal(cleaned.removed, 6);
    assert.deepEqual(cleaned.report.axelorLogins, []);
    assert.doesNotMatch(cleaned.report.xml, /boss|c2VjcmV0|srv\/prod/);
    const back = await (await stack.bridgeFetch('/api/undo', { method: 'POST', json: {} })).json();
    assert.equal(back.axelorLogins.length, 6);
    assert.deepEqual((await open(report(text(10, 'x'), { parameters: parameters.replace(AXELOR, ''), sources: source.replace(/axelor/g, '') }))).axelorLogins, []);
  });

  const AOS = '/Users/Janvier/Work/80-89-reference/81-third-party-repos/81.03-axelor-open-suite/modules';
  test('the reports of Axelor itself pass, as they pass its own check', { skip: !existsSync(AOS) }, async () => {
    const files = execFileSync('find', [AOS, '-name', '*.rptdesign', '-not', '-path', '*/build/*']).toString().trim().split('\n').slice(0, 25);
    for (const name of files) assert.deepEqual((await open(readFileSync(name, 'utf8'))).axelorLogins, [], name);
  });
});

test('the reason of the database is said in the language of the interface', async () => {
  const { explainProblem, problemsOf } = await import('../../web/src/lib/render-problems.ts');
  const { getMessages } = await import('../../web/src/i18n.ts');
  const say = (message) => explainProblem(message, getMessages('fr').renderCauses).replace(/[\u00a0\u202f]/g, ' ');
  const query = (reason) => `Cannot execute the statement for the data set: Ventes\nSQL error #1: ${reason}\n;`;
  assert.equal(say(query('ERROR: relation "sale_x" does not exist')), 'La requête du jeu de données « Ventes » a échoué : la table « sale_x » n’existe pas dans cette base');
  assert.match(say(query('ERROR: column "nom" does not exist')), /la colonne « nom » n’existe pas/);
  assert.match(say(query('something new')), /a échoué : something new/);
  assert.match(say("Can't find method org.x.RowData.getColumnName(null)."), /« org\.x\.RowData\.getColumnName »/);
  assert.deepEqual(problemsOf({ message: 'x' }), [{ message: 'x', count: 1 }]);
});

test('the AI gets the words of BIRT and the place, the user a short tag', async () => {
  const { errorRef } = await import('../../web/src/lib/chat-refs.ts');
  const ref = errorRef({ message: 'TypeError', script: 'onRender', line: 3, count: 1 }, 'x'.repeat(80), '[Label #12]');
  assert.equal(ref.label.length, 51);
  assert.match(ref.text, /TypeError\nScript: onRender, line 3\n\[Label #12\]/);
  assert.match(errorRef({ message: 'm', places: [4, 5], count: 1 }, 'x', null).text, /ids: 4, 5/);
});

test('a name that only a script reads can be given a value', async () => {
  const { undeclaredParameters } = await import('../../web/src/lib/preview.ts');
  const xml = 'params["Days"].value + params["__locale"] + params[&quot;Known&quot;] + params["Days"]';
  assert.deepEqual(undeclaredParameters(xml, [{ name: 'Known' }], 'note').map((p) => p.name), ['Days']);
});

test('an agent takes out the logins only after a yes, and never reads them', async () => {
  const { describeAction, TOOL_CLASSES } = await import('../../server/ai-permissions.mjs');
  assert.equal(TOOL_CLASSES.birt_clean_axelor_logins, 'change');
  const said = await describeAction('birt_clean_axelor_logins', {}, { report: { path: '/r/x.rptdesign', fileName: 'x.rptdesign', dataSets: [], dataSources: [], xml: 'secret', axelorLogins: [{ place: 'Password', elementId: 3 }] } });
  assert.deepEqual(said.reasons.map((r) => r.kind), ['connection']);
  assert.ok(!JSON.stringify(said).includes('secret'));
});
