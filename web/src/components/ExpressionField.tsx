import type { Messages } from '../i18n';
import { useExpressionBuilder, type ExpressionRequest } from './ExpressionBuilder';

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
      aria-label={`${t.exprOpen} · ${request.label}`}
      className="shrink-0 px-1.5 py-0.5 text-[11px] italic font-serif rounded border border-violet-300 dark:border-violet-800 text-violet-700 dark:text-violet-300 hover:bg-violet-50 dark:hover:bg-violet-950/60 disabled:opacity-40"
    >
      fx
    </button>
  );
}

interface Props extends ButtonProps {
  /** Typing in the field */
  onChange: (text: string) => void;
  /** Leaving the field, or Enter, after typing */
  onCommit?: () => void;
  required?: boolean;
  placeholder?: string;
  className?: string;
}

/** A text field for a BIRT expression, with its fx button. */
export function ExpressionField({ onChange, onCommit, required, placeholder, className = '', ...builder }: Props) {
  // A single-line field would drop the line breaks: long scripts are only edited in the builder
  const multiline = builder.value.includes('\n');

  return (
    <div className="flex items-center gap-1 min-w-0 w-full">
      <input
        type="text"
        value={multiline ? builder.value.replace(/\s+/g, ' ') : builder.value}
        readOnly={multiline}
        title={multiline ? builder.t.exprMultiline : undefined}
        disabled={builder.disabled}
        required={required}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onCommit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommit?.();
        }}
        className={`flex-1 min-w-0 ${className}`}
      />
      <ExpressionButton {...builder} />
    </div>
  );
}
