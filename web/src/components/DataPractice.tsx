import { useReducer } from 'react';
import { Check, Database, Hash, Server, Type } from 'lucide-react';
import { TourText } from './TourText';
import type { Messages } from '../i18n';
import { cn } from '../lib/cn';
import { exercises, freshPractice, invoiceLines, practiceStep } from '../lib/data-practice';
import { fill } from '../lib/data-text';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { SECTION_TITLE_CLASS } from './ui/section-title';
import { TreeRow } from './ui/tree-row';

// A distinct drag type keeps practice columns out of the editor, including across windows.
const practiceColumn = 'application/x-birt-practice-column';

export function DataPractice({ t, onClose, onFinish }: { t: Messages; onClose: () => void; onFinish: () => void }) {
  const [{ index, done, wrongColumn }, act] = useReducer(practiceStep, freshPractice);
  const copy = t.tour.practice;
  const step = exercises[index];
  const last = step === 'quantite';
  const expanded = last || (step === 'expand' && done);
  const active = 'ring-2 ring-primary';
  return (
    <Dialog
      title={copy.title}
      className="max-w-2xl"
      closeLabel={t.closeDialog}
      closeOnBackdrop={false}
      onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="mr-auto text-detail text-muted-foreground">{fill(t.tour.step, { n: String(index + 1), total: String(exercises.length) })}</span>
          {!done && <>
            <Button size="sm" variant="ghost" onClick={() => last ? onClose() : act('skip')}>{copy.skip}</Button>
            <Button size="sm" variant="outline" onClick={() => act('show')}>{copy.show}</Button>
          </>}
          <Button size="sm" variant="primary" disabled={!done} onClick={() => last ? onFinish() : act('next')}>{last ? t.tour.finish : t.tour.next}</Button>
        </div>
      }
    >
      <p className="text-muted-foreground">{copy.safe}</p>
      <p role="status" className={cn('my-3 font-medium', done && 'text-success')}>
        {done && <Check aria-hidden className="mr-2 inline size-4" />}
        <TourText>{done ? copy[`${step}Done`] : wrongColumn ? copy.retry : copy[step]}</TourText>
      </p>
      <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
        <div className="rounded-card border border-border bg-background p-2">
          <h3 className={cn(SECTION_TITLE_CLASS, 'm-2 text-muted-foreground')}>{t.dataSources}</h3>
          <div role="tree" aria-label={t.dataSources}>
            <TreeRow depth={0} label="Exemple" icon={<Server />} selected={step === 'source' && done}
              tabIndex={step === 'source' ? 0 : -1} aria-disabled={step !== 'source'}
              className={step === 'source' && !done ? active : 'cursor-default'}
              onClick={() => act('source')} />
          </div>
          <h3 className={cn(SECTION_TITLE_CLASS, 'm-2 text-muted-foreground')}>{t.dataSets}</h3>
          <div role="tree" aria-label={t.dataSets}>
            <TreeRow depth={0} label="Lignes" icon={<Database />} expanded={expanded}
              tabIndex={step === 'expand' ? 0 : -1} aria-disabled={step !== 'expand'}
              className={step === 'expand' && !done ? active : 'cursor-default'}
              onClick={() => act('expand')} onToggle={() => act('expand')} />
            {expanded && (['reference', 'quantite'] as const).map((name) => (
              <TreeRow key={name} depth={1} label={name} icon={name === 'quantite' ? <Hash /> : <Type />}
                tabIndex={last ? 0 : -1} aria-disabled={!last} selected={last && done && name === 'quantite'}
                draggable={last && !done} className={last && !done ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}
                onClick={() => act(name)}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = 'copy';
                  event.dataTransfer.setData(practiceColumn, name);
                }} />
            ))}
          </div>
        </div>
        <div className="rounded-card border border-border p-3">
          <h3 className="mb-3 text-ui font-semibold">F-2026-0142</h3>
          <table
            className={cn('w-full table-fixed text-left [&_td]:p-2 [&_th]:p-2', last && !done && active)}
            onDragOver={(event) => { if (last && event.dataTransfer.types.includes(practiceColumn)) event.preventDefault(); }}
            onDrop={(event) => {
              event.preventDefault();
              const name = event.dataTransfer.getData(practiceColumn);
              if (name === 'reference' || name === 'quantite') act(name);
            }}
          >
            <thead className="bg-fill">
              <tr><th>reference</th><th className="text-right">{last && (done ? 'quantite' : copy.drop)}</th></tr>
            </thead>
            <tbody>{invoiceLines.map((line) => (
              <tr key={line.reference} className="border-b border-border">
                <td>{line.reference}</td><td className="text-right font-medium text-link">{last && done && line.quantite}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </div>
    </Dialog>
  );
}
