import { useReducer } from 'react';
import { PRACTICE_ACTIVE, PracticeChoice, PracticeDialog, type PracticeProps } from './PracticeDialog';
import { cn } from '../lib/cn';
import { euros } from '../lib/practice';
import { freshTablesPractice, tablesExercises, tablesPages, tablesPracticeStep, tablesTabOf, tablesTabs, type TablesAction, type TablesExercise } from '../lib/tables-practice';
import { Button } from './ui/button';

/** A small copy of the `Columns, totals and groups` window, over a table of orders */
export function TablesPractice({ t, onClose, onFinish }: PracticeProps) {
  const [state, act] = useReducer(tablesPracticeStep, freshTablesPractice);
  const copy = t.tour.tablesPractice;
  const step = tablesExercises[state.index];
  const pages = tablesPages(state);
  const tabNames = { bindings: t.workbenchTabBindings, groups: t.workbenchTabGroups, sorting: t.workbenchTabSorting, filtering: t.workbenchTabFiltering };
  const choice = (of: TablesExercise, action: TablesAction, label: string, kept = false, code = false) => (
    <PracticeChoice key={action} waiting={step === of && !state.done} kept={kept} code={code} onClick={() => act(action)}>{label}</PracticeChoice>
  );
  const controls = {
    bindings: [
      choice('total', 'total:SUM', `${t.workbenchCalculations.SUM} · montant`, state.sum),
      choice('total', 'total:COUNT', t.workbenchCalculations.COUNT),
    ],
    groups: [
      choice('group', 'group:client', 'client', state.group, true),
      choice('group', 'group:amount', 'montant', false, true),
      state.group && choice('repeat', 'repeat', t.workbenchRepeatHeader, state.repeat),
    ],
    sorting: [
      choice('sort', 'sort:asc', t.workbenchSortAsc),
      choice('sort', 'sort:desc', t.workbenchSortDesc, state.sorted),
    ],
    filtering: [
      choice('filter', 'filter:only', 'statut = "Annulée"', false, true),
      choice('filter', 'filter:without', 'statut ≠ "Annulée"', state.filtered, true),
    ],
  };
  const labels = { bindings: copy.addTotal, groups: t.workbenchKeyExpr, sorting: `${t.workbenchSortExpr} montant`, filtering: copy.keep };

  return (
    <PracticeDialog title={copy.title} steps={tablesExercises} state={state} copy={copy} act={act} t={t} onClose={onClose} onFinish={onFinish}>
      <div role="group" aria-label={t.workbenchTitle} className="flex flex-wrap gap-1 border-b border-border pb-2">
        {tablesTabs.map((tab) => (
          <Button
            key={tab}
            size="sm"
            variant="ghost"
            aria-pressed={state.tab === tab}
            disabled={state.done}
            className={cn(state.tab === tab && 'bg-selected text-foreground', !state.done && state.tab !== tab && tablesTabOf[step] === tab && PRACTICE_ACTIVE)}
            onClick={() => act(`tab:${tab}`)}
          >
            {tabNames[tab]}
          </Button>
        ))}
      </div>
      <div className="flex min-h-12 flex-wrap items-center gap-2 py-2">
        <span className="text-detail text-muted-foreground">{labels[state.tab]}</span>
        {controls[state.tab]}
      </div>

      {pages.map((lines, page) => (
        <div key={page} className="mt-2 rounded-control border border-border-soft p-2">
          {pages.length > 1 && <p className="mb-1 text-detail text-muted-foreground">Page {page + 1}</p>}
          <table className="w-full table-fixed text-left text-dense [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1">
            <thead className="bg-fill"><tr><th>commande</th><th>client</th><th>statut</th><th className="text-right">montant</th></tr></thead>
            <tbody>
              {lines.map((line) => line.kind === 'row' ? (
                <tr key={line.order} className="border-b border-border-soft">
                  <td>{line.order}</td><td>{line.client}</td><td>{line.status}</td><td className="text-right font-mono">{euros(line.amount)}</td>
                </tr>
              ) : line.kind === 'header' ? (
                <tr key={`${line.client}-header`} className={cn('font-semibold', page === 1 && state.repeat && 'bg-success/10')}><td colSpan={4}>{line.client}</td></tr>
              ) : (
                <tr key={`${line.client}-footer`} className="border-b border-border font-semibold">
                  <td colSpan={3} className="text-right">Total {line.client}</td><td className="text-right font-mono">{euros(line.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </PracticeDialog>
  );
}
