// Colours of report XML in the editor. Unlike the XML of Monaco, the code inside CDATA has the colours of its own language.
import type { languages } from 'monaco-editor';

const NAME = '[\\w:.-]+';
/** `name="..."` of a property, and the language of its CDATA */
const holds = (name: string, language: string): languages.IMonarchLanguageRule => [
  new RegExp(`(name)(\\s*=\\s*)("${name}")`),
  ['attribute.name', 'delimiter', { token: 'attribute.value', switchTo: `@tag.${language}` }],
];

export const reportXml: languages.IMonarchLanguage = {
  defaultToken: '',
  tokenPostfix: '.xml',
  tokenizer: {
    root: [
      [/[^<&]+/, ''],
      [/<!--/, 'comment', '@comment'],
      [/<!\[CDATA\[/, 'delimiter.cdata', '@cdata'],
      [/(<\?)([\w:.-]+)/, ['delimiter', { token: 'metatag', next: '@tag.plain' }]],
      // Scripts and expressions are JavaScript
      [/(<)(method|expression)(?![\w:.-])/, ['delimiter', { token: 'tag', next: '@tag.javascript' }]],
      [new RegExp(`(<)(${NAME})`), ['delimiter', { token: 'tag', next: '@tag.plain' }]],
      [new RegExp(`(</)(${NAME})(\\s*)(>)`), ['delimiter', 'tag', '', 'delimiter']],
      [/&[\w#]+;/, 'string.escape'],
      [/[<&]/, ''],
    ],
    // tag.<language of the CDATA that may follow>
    tag: [
      [/\s+/, ''],
      holds('queryText', 'sql'),
      holds('content', 'html'),
      [new RegExp(`(${NAME})(\\s*=\\s*)("[^"]*"|'[^']*')`), ['attribute.name', 'delimiter', 'attribute.value']],
      [new RegExp(NAME), 'attribute.name'],
      [/"/, 'attribute.value', '@double'],
      [/'/, 'attribute.value', '@single'],
      [/[/?]>/, 'delimiter', '@pop'],
      [/>/, { token: 'delimiter', switchTo: '@after.$S2' }],
      [/=/, 'delimiter'],
    ],
    double: [[/[^"]+/, 'attribute.value'], [/"/, 'attribute.value', '@pop']],
    single: [[/[^']+/, 'attribute.value'], [/'/, 'attribute.value', '@pop']],
    after: [
      [/\s+/, ''],
      [
        /<!\[CDATA\[/,
        {
          cases: {
            '$S2==plain': { token: 'delimiter.cdata', switchTo: '@cdata' },
            '@default': { token: 'delimiter.cdata', switchTo: '@code.$S2', nextEmbedded: '$S2' },
          },
        },
      ],
      [/./, { token: '@rematch', next: '@pop' }],
    ],
    code: [[/\]\]>/, { token: 'delimiter.cdata', next: '@pop', nextEmbedded: '@pop' }]],
    cdata: [[/[^\]]+/, ''], [/\]\]>/, 'delimiter.cdata', '@pop'], [/\]/, '']],
    comment: [[/[^-]+/, 'comment'], [/-->/, 'comment', '@pop'], [/-/, 'comment']],
  },
};
