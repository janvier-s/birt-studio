import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { describe, test } from 'node:test';

registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[\w/.-]*$/.test(name) && context.parentURL?.includes('/web/src/') && !/\.\w+$/.test(name) ? `${name}.ts` : name, context),
});
const { ROM_HELP, romHelpFor } = await import('../../web/src/lib/rom-help.ts');
const { FR_ROM_LABELS } = await import('../../web/src/lib/rom-labels.ts');
const { getMessages } = await import('../../web/src/i18n.ts');

const EM_DASH = String.fromCharCode(0x2014);

describe('Properties help', () => {
  test('every known BIRT property has its own help, in English and in French', () => {
    for (const name of Object.keys(FR_ROM_LABELS)) {
      assert.ok(ROM_HELP.en[name], `English help for ${name}`);
      assert.ok(ROM_HELP.fr[name], `French help for ${name}`);
      assert.notEqual(ROM_HELP.en[name], ROM_HELP.fr[name], `French help for ${name} is translated`);
    }
    assert.deepEqual(Object.keys(ROM_HELP.en).sort(), Object.keys(ROM_HELP.fr).sort());
    for (const lang of ['en', 'fr']) {
      for (const [name, text] of Object.entries(ROM_HELP[lang])) {
        const visible = text.replace(/\*\*([^*]+)\*\*|`([^`]+)`/g, '$1$2');
        assert.doesNotMatch(visible, /\*\*|`/);
        assert.ok(visible.length <= 160, `${lang} help for ${name} stays compact`);
        assert.ok(!/default entry inherits|entrée par défaut hérite/i.test(text));
        assert.ok(text.trim().length > 20, `${lang} help for ${name} explains something`);
        assert.ok(!text.includes(EM_DASH), `${lang} help for ${name} has no em dash`);
      }
    }
  });

  test('the help says how to edit the field, not only what it is', () => {
    assert.match(ROM_HELP.en.fontFamily, /type any installed font/i);
    assert.match(ROM_HELP.en.fontFamily, /commas/i);
    assert.match(ROM_HELP.en.fontSize, /12pt/);
    assert.match(ROM_HELP.en.color, /#1F2937/);
    assert.match(ROM_HELP.en.color, /swatch|arrow/i);
    assert.match(ROM_HELP.en.height, /unit/i);
    assert.match(ROM_HELP.en.textAlign, /list/i);
    assert.match(ROM_HELP.en.highlightRules, /Add/);
    assert.match(ROM_HELP.en.style, /pencil/i);
    assert.match(ROM_HELP.en.valueExpr, /fx/);
    assert.match(ROM_HELP.fr.fontFamily, /virgules/);
    assert.match(ROM_HELP.fr.color, /hexadécimal/);
    assert.match(ROM_HELP.fr.highlightRules, /Ajouter/);
  });

  test('unknown or rare properties get advice for their type, in the right language', () => {
    assert.match(romHelpFor('en', 'rareLength', 'dimension'), /length with its unit/i);
    assert.match(romHelpFor('fr', 'rareLength', 'dimension'), /longueur avec son unité/i);
    assert.match(romHelpFor('en', 'rareColour', 'color'), /#1F2937/);
    assert.match(romHelpFor('fr', 'rareColour', 'color'), /hexadécimal/);
    assert.match(romHelpFor('en', 'rareFlag', 'boolean'), /Check/);
    assert.match(romHelpFor('fr', 'rareFlag', 'boolean'), /Cochez/);
    assert.match(romHelpFor('en', 'rareFormula', 'expression'), /fx/);
    assert.match(romHelpFor('en', 'rareList', 'struct'), /Add/);
    assert.ok(romHelpFor('en', 'rareThing', 'somethingNew').length > 20);
  });

  test('structure members use their own help when the plain name is ambiguous', () => {
    assert.equal(romHelpFor('en', 'name', 'string', 'ComputedColumn'), ROM_HELP.en['ComputedColumn.name']);
    assert.equal(romHelpFor('en', 'uri', 'expression', 'Action'), ROM_HELP.en['Action.uri']);
    assert.equal(romHelpFor('fr', 'format', 'string', 'HideRule'), ROM_HELP.fr['HideRule.format']);
    assert.match(romHelpFor('en', 'operator', 'choice', 'FilterCondition'), /Comparison operator/i);
    assert.match(romHelpFor('en', 'value1.0', 'expression', 'FilterCondition'), /compared with/i);
    assert.equal(romHelpFor('en', 'defaultValue.1', 'expression'), ROM_HELP.en.defaultValue);
    assert.equal(romHelpFor('en', 'pageVariables.Step', 'expression'), ROM_HELP.en.pageVariable);
    assert.equal(romHelpFor('en', 'toc.expressionValue', 'expression'), ROM_HELP.en['toc.expressionValue']);
  });

  test('the French interface keeps French help while Eclipse BIRT labels stay English', () => {
    const frEclipse = getMessages('fr', true);
    const en = getMessages('en');
    const fr = getMessages('fr');
    assert.equal(frEclipse.romHelp('fontFamily', 'string'), fr.romHelp('fontFamily', 'string'));
    assert.notEqual(frEclipse.romHelp('fontFamily', 'string'), en.romHelp('fontFamily', 'string'));
    assert.match(frEclipse.romHelp('fontFamily', 'string'), /première police disponible/);
    assert.equal(frEclipse.romLabels.fontFamily, undefined, 'the eclipse terms leave the BIRT label in English');
    assert.ok(!frEclipse.romHelp('fontFamily', 'string').includes(EM_DASH));
  });

  test('tooltips keep a dark surface in dark mode instead of inverting to white', () => {
    const tooltip = readFileSync(new URL('../../web/src/components/ui/tooltip.tsx', import.meta.url), 'utf8');
    const help = readFileSync(new URL('../../web/src/components/ui/field-help.tsx', import.meta.url), 'utf8');
    const css = readFileSync(new URL('../../web/src/index.css', import.meta.url), 'utf8');
    assert.match(tooltip, /bg-tooltip/);
    assert.match(tooltip, /text-tooltip-foreground/);
    assert.match(tooltip, /border-tooltip-border/);
    assert.doesNotMatch(tooltip, /bg-foreground|text-background/);
    assert.match(help, /tooltip-foreground/);
    assert.doesNotMatch(help, /background\//);
    assert.match(css, /\.dark\s*\{[\s\S]*?--tooltip:/);
    assert.match(css, /\.dark\s*\{[\s\S]*?--tooltip-border:/);
  });

  test('the new source files contain no em dash', () => {
    for (const file of ['web/src/lib/rom-help.ts', 'web/src/components/rom/PropertyHelp.tsx', 'web/src/components/ui/field-help.tsx']) {
      assert.ok(!readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').includes(EM_DASH), file);
    }
  });
});
