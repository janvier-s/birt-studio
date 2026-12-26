import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { elementName, typeName } from '../../web/src/lib/element-name.ts';
import { getSetting, setSetting, resetSome } from '../../web/src/lib/settings.ts';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { getMessages } = await import('../../web/src/i18n.ts');

test('Eclipse terminology defaults to on and is remembered independently of the interface language', () => {
  const values = new Map();
  globalThis.localStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
  assert.equal(getSetting('eclipseTerms'), 'on');
  setSetting('eclipseTerms', 'off');
  assert.equal(values.get('birt-studio-eclipse-terms'), 'off');
  setSetting('lang', 'en');
  assert.equal(getMessages('en', true), getMessages('en'));
  setSetting('lang', 'fr');
  assert.equal(getSetting('eclipseTerms'), 'off');
  resetSome(['eclipseTerms']);
  assert.equal(getSetting('eclipseTerms'), 'on');
});

test('English design labels leave French commands, report content and insertion defaults alone', () => {
  const fr = getMessages('fr');
  const mixed = getMessages('fr', true);
  assert.equal(typeName(fr, 'Grid'), 'Grille');
  assert.equal(typeName(mixed, 'Grid'), 'Grid');
  assert.equal(elementName(mixed, { type: 'Table', id: 8 }), 'Table #8');
  assert.equal(elementName(mixed, { type: 'Table', id: 8, name: 'Mes ventes' }), 'Mes ventes');
  assert.equal(elementName(mixed, { type: 'Text', id: 9, text: 'Corps du texte' }), 'Text · Corps du texte');
  for (const [slot, label] of Object.entries({ body: 'Body', header: 'Header', detail: 'Detail', footer: 'Footer' })) {
    assert.equal(mixed.canvasBands[slot], label);
  }
  assert.match(mixed.emptyBody, /Body/);
  assert.equal(mixed.masterPages, 'Master Pages');
  assert.equal(mixed.dataSources, 'Data Sources');
  assert.equal(mixed.dataSets, 'Data Sets');
  assert.equal(mixed.parameters, 'Report Parameters');
  for (const key of ['rename', 'canvasInsert', 'newLabelText', 'newHeaderText', 'newFooterText']) {
    assert.equal(mixed[key], fr[key], key);
  }
  assert.equal(getMessages('fr').canvasBands.header, 'En-tête');
});

test('the Data tour uses the section labels shown in the editor', () => {
  for (const enabled of [true, false]) {
    const t = getMessages('fr', enabled);
    const steps = t.tour.list.data.steps;
    assert.equal(steps.sources[0], '1. ' + t.dataSources);
    assert.equal(steps.sets[0], '2. ' + t.dataSets);
    assert.equal(steps.parameters[0], t.parameters);
    assert.equal(t.tour.practice.expand.includes('Data Sets'), enabled);
    assert.equal(t.tour.list.start.steps.structure[1].includes('Body'), enabled);
    assert.equal(t.tour.tips.data.includes('Detail'), enabled);
  }
});

test('Chat and Help describe the current French interface to the agent', async () => {
  const { promptParts } = await import('../../server/ai-plan.mjs');
  for (const mode of ['report', 'help']) {
    const rules = (lang, eclipseTerms) => promptParts({ mode, lang, eclipseTerms, root: process.cwd(), message: '' })[0].text;
    assert.match(rules('fr', true), /Reply in French.*Data Sets and Report Parameters/);
    assert.match(rules('fr', false), /Jeux de données and Paramètres/);
    assert.equal(rules('en', true), rules('en', false));
  }
});
