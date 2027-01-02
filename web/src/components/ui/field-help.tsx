import { createContext, useContext, type ReactElement } from 'react';
import { Tooltip } from './tooltip';

const HasHelp = createContext(false);

// Only literals and emphasis are supported. Keep the rest as plain React text.
function HelpText({ text }: { text: string }) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part, i) => {
    if (part.startsWith('`')) {
      return <code key={i} className="rounded-[4px] border border-tooltip-foreground/15 bg-tooltip-foreground/10 px-1 font-mono text-[0.94em]">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('**')) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>;
    return part;
  });
}

interface Props {
  text?: string;
  technical?: string;
  side?: 'top' | 'bottom' | 'left' | 'right';
  children: ReactElement;
}

export function FieldHelp({ text, technical, side, children }: Props) {
  // A property can wrap an expression field. Prefer its more specific explanation.
  const nested = useContext(HasHelp);
  if (!text || nested) return children;
  return (
    <HasHelp.Provider value>
      <Tooltip wide side={side} label={
        <span className="block text-left [overflow-wrap:anywhere]">
          <HelpText text={text} />
          {technical && (
            <span className="mt-1.5 block border-t border-tooltip-foreground/20 pt-1.5 font-mono text-[11px] leading-tight opacity-75">
              {technical}
            </span>
          )}
        </span>
      }>
        {children}
      </Tooltip>
    </HasHelp.Provider>
  );
}
