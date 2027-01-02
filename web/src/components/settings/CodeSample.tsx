import Editor from '@monaco-editor/react';
import { useCodeOptions } from '../../lib/code-options';
import { useCodeTheme } from '../../lib/look';
import { EDITOR_OPTIONS } from '../../monacoSetup';

const SAMPLE = `<table id="23" name="Factures">
    <property name="width">100%</property>
    <detail>
        <row id="31">
            <cell id="32">
                <data id="33" name="Total">
                    <expression name="valueExpr">row["TOTAL"] != null</expression>
                </data>
            </cell>
        </row>
    </detail>
</table>`;

/** A real editor, to see the settings at once */
export default function CodeSample({ label }: { label: string }) {
  const options = useCodeOptions();
  const theme = useCodeTheme();
  return (
    <div className="h-44 shrink-0 overflow-hidden rounded-card border border-border">
      <Editor height="100%" path="settings-sample.xml" language="xml" theme={theme} defaultValue={SAMPLE} options={{ ...EDITOR_OPTIONS, ...options, ariaLabel: label }} />
    </div>
  );
}
