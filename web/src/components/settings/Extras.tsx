import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { fill } from '../../lib/data-text';
import { extraText } from '../../lib/extra-text';
import { mayNotify } from '../../lib/notify-done';
import { useSetting } from '../../lib/settings';
import { settingsFromText, settingsToText } from '../../lib/settings-file';
import { Button } from '../ui/button';
import { SettingRow, Switch } from './SettingRow';

export function NotifyRow() {
  const text = extraText().settings;
  const [on, setOn] = useSetting('notifyDone');
  const [refused, setRefused] = useState(false);
  async function change(wanted: boolean) {
    const allowed = !wanted || (await mayNotify());
    setRefused(!allowed);
    setOn(wanted && allowed ? 'on' : 'off');
  }
  return (
    <SettingRow title={text.notify} hint={text.notifyHint} control={<Switch label={text.notify} checked={on === 'on'} onChange={(wanted) => void change(wanted)} />}>
      {refused && <p role="alert" className="text-dense text-warning">{text.notifyRefused}</p>}
    </SettingRow>
  );
}

export function SettingsFileRow() {
  const text = extraText().settings;
  const input = useRef<HTMLInputElement>(null);
  const [told, setTold] = useState('');

  function save() {
    const url = URL.createObjectURL(new Blob([settingsToText()], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'birt-studio-reglages.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setTold('');
  }

  async function load(file: File | undefined) {
    if (!file) return;
    const result = settingsFromText(await file.text());
    // The language may have changed with them
    const now = extraText().settings;
    setTold(!result ? now.bad : [fill(now.loaded, { n: String(result.loaded) }), result.skipped ? fill(now.skipped, { n: String(result.skipped) }) : ''].filter(Boolean).join(' '));
  }

  return (
    <SettingRow
      title={text.file}
      hint={text.fileHint}
      control={
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={save}><Download aria-hidden />{text.save}</Button>
          <Button variant="outline" size="sm" onClick={() => input.current?.click()}><Upload aria-hidden />{text.load}</Button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label={text.load}
            onChange={(e) => {
              void load(e.target.files?.[0]);
              // The same file can be chosen again
              e.target.value = '';
            }}
          />
        </div>
      }
    >
      {told && <p role="status" className="text-dense">{told}</p>}
    </SettingRow>
  );
}
