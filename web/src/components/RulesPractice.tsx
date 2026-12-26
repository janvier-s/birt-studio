import { useReducer } from 'react';
import { PRACTICE_ACTIVE, PracticeChoice, PracticeDialog, type PracticeProps } from './PracticeDialog';
import { cn } from '../lib/cn';
import { euros } from '../lib/practice';
import { citiesOf, freshRulesPractice, rulesCountries, rulesExercises, rulesPracticeStep, rulesView, type City, type Country, type RulesAction, type RulesExercise } from '../lib/rules-practice';
import { Select } from './ui/select';

/** Two linked lists, the query they filter, then the rules that hide, colour and rename */
export function RulesPractice({ t, onClose, onFinish }: PracticeProps) {
  const [state, act] = useReducer(rulesPracticeStep, freshRulesPractice);
  const copy = t.tour.rulesPractice;
  const step = rulesExercises[state.index];
  const asking = step === 'answer' && !state.done;
  const choice = (of: RulesExercise, action: RulesAction, label: string, kept = false) => (
    <PracticeChoice key={action} waiting={step === of && !state.done} kept={kept} onClick={() => act(action)}>{label}</PracticeChoice>
  );
  const rules = {
    hide: [t.groups.Visibility ?? 'Visibility', choice('hide', 'hide:always', copy.hideAlways), choice('hide', 'hide:zero', copy.hideZero, state.hideZero)],
    highlight: [t.groups['Highlights & Map'] ?? 'Highlights & Map', choice('highlight', 'color:under', copy.redUnder), choice('highlight', 'color:over', copy.redOver, state.red)],
    map: [t.groups['Highlights & Map'] ?? 'Highlights & Map', choice('map', 'map:reversed', copy.mapReversed), choice('map', 'map:paid', copy.mapPaid, state.mapped)],
  };

  return (
    <PracticeDialog title={copy.title} steps={rulesExercises} state={state} copy={copy} act={act} t={t} onClose={onClose} onFinish={onFinish}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border pb-3">
        <span className="text-detail font-medium text-muted-foreground">{t.parameters}</span>
        <label className="flex items-center gap-2 text-dense">
          Pays
          <Select value={state.country} disabled={!asking} className={cn('w-32 rounded-control', asking && state.country !== 'France' && PRACTICE_ACTIVE)} onChange={(e) => e.target.value && act(`country:${e.target.value as Country}`)}>
            <option value="">{copy.pick}</option>
            {Object.keys(rulesCountries).map((name) => <option key={name}>{name}</option>)}
          </Select>
        </label>
        <label className="flex items-center gap-2 text-dense">
          Ville
          <Select value={state.city} disabled={!asking || !state.country} className={cn('w-32 rounded-control', asking && state.country === 'France' && PRACTICE_ACTIVE)} onChange={(e) => e.target.value && act(`city:${e.target.value as City}`)}>
            <option value="">{copy.pick}</option>
            {citiesOf(state).map((name) => <option key={name}>{name}</option>)}
          </Select>
        </label>
      </div>

      <div className="flex min-h-12 flex-wrap items-center gap-2 border-b border-border py-2 text-dense">
        {step === 'answer' || step === 'mark' ? (
          <>
            <code className="w-full font-mono">SELECT * FROM facture WHERE ville = <strong className="text-link">?</strong></code>
            <span className="font-mono text-muted-foreground">? =</span>
            {choice('mark', 'mark:montant', copy.markColumn)}
            {choice('mark', 'mark:Ville', copy.markParameter, state.linked)}
          </>
        ) : (
          <>
            <span className="text-detail text-muted-foreground">{rules[step][0]}</span>
            {rules[step].slice(1)}
          </>
        )}
      </div>

      <table className="mt-3 w-full table-fixed text-left text-dense [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1">
        <thead className="bg-fill"><tr><th>facture</th><th>ville</th><th className="text-right">montant</th><th className="text-right">remise</th><th>statut</th></tr></thead>
        <tbody>
          {rulesView(state).map((row) => (
            <tr key={row.invoice} className="h-8 border-b border-border-soft">
              <td>{row.invoice}</td>
              <td>{row.city}</td>
              <td className={cn('text-right font-mono', row.red && 'font-semibold text-destructive')}>{euros(row.amount)}</td>
              <td className="text-right font-mono">{row.discountShown && euros(row.discount)}</td>
              <td>{row.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </PracticeDialog>
  );
}
