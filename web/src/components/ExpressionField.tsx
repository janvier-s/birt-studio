import { FieldHelp } from './ui/field-help';
import type { Messages } from '../i18n';
import { cn, FOCUS_RING } from '../lib/cn';
import { CONTROL_CLASS } from './ui/field';
import type { ExpressionRequest } from '../lib/expression-request';
import { useExpressionBuilder } from './ExpressionBuilder';

interface ButtonProps extends ExpressionRequest {
  t: Messages;
  disabled?: boolean;
}

/** The fx button that opens the builder */
export function ExpressionButton({ t, disabled, ...request }: ButtonProps) {
  const open = useExpressionBuilder();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => open(request)}
      title={`${t.exprOpen} · ${request.label}`}
      aria-label={`${t.exprOpen} · ${request.label} · fx`}
      className={cn('inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-control font-serif text-ui font-semibold italic text-link hover:bg-fill disabled:pointer-events-none disabled:opacity-40', FOCUS_RING)}
    >
      fx
    </button>
  );
}

interface Props extends ButtonProps {
  /** When a label of its own names the field */
  id?: string;
  /** Typing in the field */
  onChange: (text: string) => void;
  /** Leaving the field, or Enter, after typing */
  onCommit?: () => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

/** A text field for a BIRT expression, with its fx button. */
export function ExpressionField({ id, onChange, onCommit, required, placeholder, className = '', ...builder }: Props) {
  // A single-line field would drop the line breaks: long scripts are only edited in the builder
  const multiline = builder.value.includes('\n');

  return (
    <div className="relative flex w-full min-w-0 items-center">
      <FieldHelp text={multiline ? builder.t.exprMultiline : builder.t.romHelp('expression', 'expression')}>
        <input
          id={id}
          aria-label={id ? undefined : builder.label}
          type="text"
          value={multiline ? builder.value.replace(/\s+/g, ' ') : builder.value}
          readOnly={multiline}
          disabled={builder.disabled}
          required={required}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onCommit?.();
          }}
          // The room for the fx button wins over the padding of the caller
          className={cn(CONTROL_CLASS, 'flex-1', className, 'pr-8')}
        />
      </FieldHelp>
      <span className="absolute right-0.5 flex">
        <ExpressionButton {...builder} />
      </span>
    </div>
  );
}
