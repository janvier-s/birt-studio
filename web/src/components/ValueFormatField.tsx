import { useEffect, useState } from 'react';
import type { Messages } from '../i18n';
import { FORMAT_LOCALES, formatEntry, presetsOf } from '../lib/value-format';
import { Input } from './ui/field';
import { Select } from './ui/select';

interface Props {
  structName: string;
  label: string;
  /** The format of the item, or undefined when it has none */
  entry?: Record<string, string>;
  disabled?: boolean;
  t: Messages;
  onSet: (entry: Record<string, string>) => Promise<void>;
  onClear: () => Promise<void>;
}

/** The format of a number, a date or a text: a ready-made one, or any BIRT pattern. */
export function ValueFormatField({ structName, label, entry, disabled, t, onSet, onClear }: Props) {
  const d = t.data;
  const locale = entry?.locale ?? '';
  // Eclipse may store a named format alone, such as "Fixed"
  const pattern = entry?.pattern ?? (entry?.category && entry.category !== 'Unformatted' ? entry.category : '');
  const [draft, setDraft] = useState(pattern);
  const [typing, setTyping] = useState(false);
  const [refused, setRefused] = useState(0);
  useEffect(() => setDraft(pattern), [pattern, refused]);

  const french = (locale || d.formatLocale).startsWith('fr');
  const options =
    structName === 'StringFormatValue'
      ? [{ pattern: '>', text: d.uppercase }, { pattern: '<', text: d.lowercase }]
      : presetsOf(structName).map((p) => ({ pattern: p.pattern, text: french ? p.fr : p.en }));
  const known = options.some((o) => o.pattern === pattern);
  const custom = typing || (pattern !== '' && !known);

  // The panel shows why a value was refused; the field goes back to the stored one
  const run = (change: Promise<void>) => change.catch(() => setRefused((n) => n + 1));
  const set = (next: string, nextLocale = locale) => run(next ? onSet(formatEntry(next, nextLocale)) : onClear());
  const commitDraft = () => {
    if (draft.trim() !== pattern) void set(draft.trim());
  };

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Select
        aria-label={label}
        disabled={disabled}
        className="min-w-32 flex-1"
        value={custom ? 'custom' : pattern}
        onChange={(e) => {
          const next = e.target.value;
          setTyping(next === 'custom');
          if (next !== 'custom') void set(next, entry ? locale : structName === 'StringFormatValue' ? '' : d.formatLocale);
        }}
      >
        <option value="">{d.noFormat}</option>
        {options.map((o) => (
          <option key={o.pattern} value={o.pattern}>
            {o.text}
          </option>
        ))}
        <option value="custom">{d.customFormat}</option>
      </Select>
      {custom && (
        <Input
          aria-label={d.formatPattern}
          title={d.formatPattern}
          placeholder={structName === 'NumberFormatValue' ? '#,##0.00 €' : structName === 'StringFormatValue' ? '@@@ @@@' : 'dd/MM/yyyy'}
          disabled={disabled}
          className="w-32 font-mono"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft();
          }}
        />
      )}
      {pattern !== '' && structName !== 'StringFormatValue' && (
        <Select aria-label={d.formatLanguage} title={d.formatLanguage} disabled={disabled} className="w-36" value={locale} onChange={(e) => void set(pattern, e.target.value)}>
          <option value="">{d.reportLanguage}</option>
          {locale && !FORMAT_LOCALES.some(([code]) => code === locale) && <option value={locale}>{locale}</option>}
          {FORMAT_LOCALES.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
