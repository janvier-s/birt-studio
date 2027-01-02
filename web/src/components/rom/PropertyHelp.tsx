import type { ReactElement } from 'react';
import type { Messages } from '../../i18n';
import { FieldHelp } from '../ui/field-help';

interface Props {
  t: Messages;
  /** Technical name of the property or structure member */
  name: string;
  type: string;
  /** Name of the structure, to choose help for a member such as another `name` */
  context?: string;
  /** Property that owns a structure member, shown before its name in the footer */
  prefix?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactElement;
}

/** What a Properties field does and how to edit it, with its technical name and type in a subtle footer. */
export function PropertyHelp({ t, name, type, context, prefix, side = 'bottom', children }: Props) {
  const text = t.romHelp(name, type, context);
  const technical = `${prefix ? `${prefix}.` : ''}${name} · ${type}`;
  return <FieldHelp text={text} technical={technical} side={side}>{children}</FieldHelp>;
}
