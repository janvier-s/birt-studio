import { createContext, useContext } from 'react';
import { Play } from 'lucide-react';
import type { Messages } from '../i18n';
import type { TourId } from '../lib/tours';
import { TOUR_IDS } from '../lib/tours';
import { UI_REFS } from '../lib/ui-refs';
import { typeIcon } from './VisualBuilder';

export const UiActions = createContext<{
  t: Messages; point: (id: string) => void; startTour: (id: TourId) => void;
  /** The name of an element of the report, null when it is not in it */
  elementName: (id: number) => string | null;
  elementType: (id: number) => string;
  showElement: (id: number) => void;
  /** Types a command of the AI in the terminal, without Enter */
  runCommand?: (command: string) => void;
} | null>(null);

const CHIP = 'mx-0.5 inline-flex items-center gap-1 rounded-md border border-primary/40 bg-primary/10 px-1.5 align-baseline font-medium text-foreground hover:bg-primary/25 [&>svg]:size-3.5 [&>svg]:shrink-0';

/** A control of the app inside an answer: its own icon and name. A click shows where it is, or starts a tour. */
export function UiChip({ kind, id }: { kind: 'ui' | 'tour' | 'el'; id: string }) {
  const actions = useContext(UiActions);
  if (!actions) return <>{id}</>;
  const { t } = actions;
  if (kind === 'el') {
    const name = actions.elementName(Number(id));
    if (name === null) return <>#{id}</>;
    return <button type="button" className={CHIP} title={t.tour.showMe} onClick={() => actions.showElement(Number(id))}>{typeIcon(actions.elementType(Number(id)))}{name}</button>;
  }
  if (kind === 'tour') {
    const tour = TOUR_IDS.find((x) => x === id);
    if (!tour) return <>{id}</>;
    return <button type="button" className={CHIP} onClick={() => actions.startTour(tour)}><Play aria-hidden />{t.tour.list[tour].title}</button>;
  }
  const ref = Object.hasOwn(UI_REFS, id) ? UI_REFS[id] : undefined;
  if (!ref) return <>{id}</>;
  const Icon = ref.icon;
  return <button type="button" className={CHIP} title={t.tour.showMe} onClick={() => actions.point(id)}><Icon aria-hidden />{ref.label(t)}</button>;
}
