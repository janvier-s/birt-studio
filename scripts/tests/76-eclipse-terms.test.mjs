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

test('English design, panel and property labels leave French commands, report content and insertion defaults alone', () => {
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
  assert.equal(mixed.sidebarOutline, 'Outline');
  assert.equal(mixed.sidebarData, 'Data');
  assert.equal(mixed.canvasResources, 'Resources');
  assert.equal(mixed.romProperties, 'Properties');
  assert.equal(mixed.masterPages, 'Master Pages');
  assert.equal(mixed.dataSources, 'Data Sources');
  assert.equal(mixed.dataSets, 'Data Sets');
  assert.equal(mixed.parameters, 'Report Parameters');
  // Property tabs, ROM property names and choices fall back to the English Eclipse BIRT names
  for (const group of ['All', 'General', 'Font & Text', 'Border', 'Spacing', 'Background', 'Page Break', 'Visibility', 'Highlights & Map', 'Data & Binding', 'Format', 'Advanced', 'Report Item', 'Text']) {
    assert.equal(mixed.groups[group] || group, group, group);
  }
  assert.equal(fr.groups.General, 'Général');
  assert.equal(fr.groups['Highlights & Map'], 'Selon la valeur');
  assert.equal(fr.groups['Report Item'], 'Élément');
  assert.equal(fr.groups.Text, 'Sens du texte');
  for (const prop of ['verticalAlign', 'bookmark', 'toc.expressionValue', 'height', 'width', 'style']) {
    assert.equal(mixed.romLabels[prop], undefined, prop);
    assert.ok(fr.romLabels[prop], prop);
  }
  assert.deepEqual(mixed.romChoices, {});
  assert.deepEqual(mixed.data.fields, {});
  for (const key of ['rename', 'canvasInsert', 'newLabelText', 'newHeaderText', 'newFooterText']) {
    assert.equal(mixed[key], fr[key], key);
  }
  assert.equal(getMessages('fr').canvasBands.header, 'En-tête');
});

test('the tours use the panel, section and property labels shown in the editor', () => {
  for (const enabled of [true, false]) {
    const t = getMessages('fr', enabled);
    const steps = t.tour.list.data.steps;
    assert.equal(steps.sources[0], '1. ' + t.dataSources);
    assert.equal(steps.sets[0], '2. ' + t.dataSets);
    assert.equal(steps.parameters[0], t.parameters);
    assert.equal(steps.section[1].includes('`' + t.sidebarData + '`'), true);
    assert.equal(t.tour.practice.expand.includes('Data Sets'), enabled);
    assert.equal(t.tour.list.start.steps.structure[0], t.sidebarOutline);
    assert.equal(t.tour.list.start.steps.structure[1].includes('Body'), enabled);
    assert.equal(t.tour.list.start.steps.properties[0], t.romProperties);
    assert.equal(t.tour.list.properties.steps.panel[1].includes('`' + t.sidebarOutline + '`'), true);
    assert.equal(t.tour.list.properties.steps.groups[1].includes(enabled ? '`Border`' : '`Bordure`'), true);
    assert.equal(t.tour.list.properties.steps.search[1].includes(enabled ? '`margin`' : '`marge`'), true);
    assert.equal(t.tour.list.pdf.steps.panel[1].includes('`' + t.sidebarOutline + '`'), true);
    assert.equal(t.tour.list.layout.steps.insert[0], enabled ? 'Grid ou Table' : 'Grille ou Tableau');
    assert.equal(t.tour.list.layout.steps.breaks[1].includes(enabled ? '`Page Break`' : '`Saut de page`'), true);
    assert.equal(t.tour.layoutPractice.pageNum.includes(enabled ? '`Page Footer`' : '`Pied de page`'), true);
    assert.equal(t.tour.list.tables.steps.rows[1].includes(enabled ? '`Detail`' : '`Détail`'), true);
    assert.equal(t.tour.list.tables.steps.repeat[1].includes('`' + (t.groups['Page Break'] ?? 'Page Break') + '`'), true);
    assert.equal(t.tour.tablesPractice.totalDone.includes('`Group footer`'), enabled);
    assert.equal(t.tour.tips.tables.includes('`Footer`'), enabled);
    assert.equal(t.tour.list.rules.steps.parameters[1].includes('`' + t.parameters + '`'), true);
    assert.equal(t.tour.list.rules.steps.visibility[1].includes('`' + (t.groups.Visibility ?? 'Visibility') + '`'), true);
    assert.equal(t.tour.list.rules.steps.highlight[1].includes('`' + (t.groups['Highlights & Map'] ?? 'Highlights & Map') + '`'), true);
    assert.equal(t.tour.tips.rules.includes('`Report Parameter`'), enabled);
    assert.equal(t.tour.list.scripts.steps.formula[1].includes('`' + t.exprTitle + '`'), true);
    assert.equal(t.tour.list.scripts.steps.code[1].includes('`' + t.scripts + '`'), true);
    assert.equal(t.tour.list.scripts.steps.code[1].includes('`Data Set`'), enabled);
    assert.equal(t.tour.list.axelor.steps.source[1].includes('`Data Source`'), enabled);
    assert.equal(t.tour.list.axelor.steps.parameters[1].includes('`Report Parameters`'), enabled);
    assert.equal(t.tour.list.axelor.steps.fonts[1].includes('`' + t.settings.fonts + '`'), true);
    const { code, versions } = t.tour.list;
    assert.equal(code.steps.sync[1].includes('`' + t.sidebarOutline + '`'), true);
    assert.equal(code.steps.definition[1].includes('`' + t.codeDefinition + '`') && code.steps.definition[1].includes('`' + t.codeUses + '`'), true);
    assert.equal(code.steps.definition[1].includes('`Data Set`'), enabled);
    assert.equal(code.steps.apply[1].includes('`' + t.codeApply + '`'), true);
    assert.equal(t.tour.codePractice.definition.includes('`Style`'), enabled);
    assert.equal(versions.steps.saved[1].includes('`' + t.versions.save + '`'), true);
    assert.equal(versions.steps.compare[1].includes('`' + t.versions.compare + '`'), true);
    assert.equal(versions.steps.compare[1].includes('`Table`'), enabled);
    assert.equal(versions.steps.restore[1].includes('`' + t.versions.restore + '`') && versions.steps.restore[1].includes('`' + t.undo + '`'), true);
    assert.equal(versions.steps.templates[1].includes('`' + t.templates.saveOpen + '`') && versions.steps.templates[1].includes('`' + t.settings.templates + '`'), true);
    assert.equal(t.tour.versionsPractice.compare.includes('`Footer`'), enabled);
    assert.equal(t.tour.tips.layout.includes(enabled ? '`Grid`' : '`Grille`'), true);
    assert.equal(t.tour.tips.data.includes('Detail'), enabled);
    assert.equal(t.tour.tips.properties.includes('`' + t.romProperties + '`'), true);
    for (const tour of Object.values(t.tour.list)) {
      for (const [head, text] of Object.values(tour.steps)) assert.ok(head && text.length < 190, text);
    }
  }
});

test('Chat and Help describe the current French interface to the agent', async () => {
  const { promptParts } = await import('../../server/ai-plan.mjs');
  for (const mode of ['report', 'help']) {
    const rules = (lang, eclipseTerms) => promptParts({ mode, lang, eclipseTerms, root: process.cwd(), message: '' })[0].text;
    assert.match(rules('fr', true), /Reply in French.*Outline, Data, Resources, Properties.*Data Sets, Report Parameters.*Highlights & Map.*Vertical align, Bookmark, TOC.*sans-serif, serif, monospace/);
    assert.match(rules('fr', false), /Structure, Données, Ressources, Propriétés.*Jeux de données, Paramètres.*sans-serif, serif and monospace/);
    assert.equal(rules('en', true), rules('en', false));
  }
});

test('French font categories and ROM choices keep standard CSS font family names', () => {
  const fr = getMessages('fr');
  assert.equal(fr.fontsPage.kinds.sans, 'Sans-serif');
  assert.equal(fr.fontsPage.kinds.serif, 'Serif');
  assert.equal(fr.fontsPage.kinds.mono, 'Monospace');
  for (const font of ['serif', 'sans-serif', 'monospace']) {
    assert.equal(fr.romChoices[font], undefined, font);
  }
});
