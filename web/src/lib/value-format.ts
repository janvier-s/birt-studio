/** Ready-made formats, with what they give in French or in English. */
export interface Preset {
  pattern: string;
  fr: string;
  en: string;
}

const NUMBERS: Preset[] = [
  { pattern: '#,##0', fr: '1 235', en: '1,235' },
  { pattern: '#,##0.00', fr: '1 234,50', en: '1,234.50' },
  { pattern: '#,##0.00 €', fr: '1 234,50 €', en: '1,234.50 €' },
  { pattern: '$#,##0.00', fr: '$1 234,50', en: '$1,234.50' },
  { pattern: '0.0%', fr: '25,6%', en: '25.6%' },
];
const DATES: Preset[] = [
  { pattern: 'dd/MM/yyyy', fr: '05/01/2026', en: '05/01/2026' },
  { pattern: 'd MMMM yyyy', fr: '5 janvier 2026', en: '5 January 2026' },
  { pattern: 'MMMM yyyy', fr: 'janvier 2026', en: 'January 2026' },
  { pattern: 'yyyy-MM-dd', fr: '2026-01-05', en: '2026-01-05' },
];
const TIMES: Preset[] = [
  { pattern: 'HH:mm', fr: '14:30', en: '14:30' },
  { pattern: 'HH:mm:ss', fr: '14:30:00', en: '14:30:00' },
];
const DATE_TIMES: Preset[] = [...DATES, { pattern: 'dd/MM/yyyy HH:mm', fr: '05/01/2026 14:30', en: '05/01/2026 14:30' }, ...TIMES];

const PRESETS: Record<string, Preset[]> = {
  NumberFormatValue: NUMBERS,
  DateTimeFormatValue: DATE_TIMES,
  DateFormatValue: DATES,
  TimeFormatValue: TIMES,
  StringFormatValue: [],
};

export const isValueFormat = (structName?: string) => !!structName && structName in PRESETS;
export const presetsOf = (structName: string) => PRESETS[structName] ?? [];

export const FORMAT_LOCALES: [code: string, name: string][] = [
  ['fr_FR', 'Français'],
  ['fr_CH', 'Français (Suisse)'],
  ['en_US', 'English (US)'],
  ['en_GB', 'English (UK)'],
  ['de_DE', 'Deutsch'],
  ['es_ES', 'Español'],
  ['it_IT', 'Italiano'],
];

/** The fields BIRT stores for a pattern. Upper and lower case have their own names. */
export function formatEntry(pattern: string, locale: string): Record<string, string> {
  const category = pattern === '>' || pattern === '<' ? pattern : 'Custom';
  return { category, pattern, ...(locale && { locale }) };
}
