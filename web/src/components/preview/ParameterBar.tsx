import { useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff } from 'lucide-react';
import type { ParameterChoices } from '../../api';
import type { Messages } from '../../i18n';
import { cn, FOCUS_RING } from '../../lib/cn';
import { fill } from '../../lib/data-text';
import { parameterText } from '../../lib/parameter-text';
import { allAnswers, byGroup, isSecret, oneAnswer } from '../../lib/preview';
import type { ElementNode, ParamValue } from '../../types';
import { ListAnswer } from '../ParameterAnswer';
import { Button } from '../ui/button';
import { Field, Input } from '../ui/field';
import { IconButton } from '../ui/icon-button';
import { InlineAlert } from '../ui/inline-alert';

/** Why a list could not be read: its value can still be written */
export function listProblem(list: ParameterChoices | undefined): string | undefined {
  if (!list?.error) return undefined;
  return list.code === 'DDL_BLOCKED' ? parameterText().listWrites : fill(parameterText().listFailed, { reason: list.error });
}

/** The field of a parameter. A password is hidden until asked for. */
export function ParamInput({ id, secret, value, onChange, placeholder, missing, t }: {
  id: string;
  secret: boolean;
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
  missing: boolean;
  t: Messages;
}) {
  const [shown, setShown] = useState(false);
  return (
    <span className="relative flex min-w-0">
      <Input
        id={id}
        type={secret && !shown ? 'password' : 'text'}
        autoComplete="off"
        className={cn('font-mono', secret && 'pr-8')}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={missing || undefined}
      />
      {secret && (
        <IconButton label={shown ? t.hidePassword : t.showPassword} className="absolute right-0.5 top-0.5 size-6" onClick={() => setShown((v) => !v)}>
          {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </IconButton>
      )}
    </span>
  );
}

/** The parameters of the report, above its preview. The answers and the lists belong to the panel. */
export function ParameterBar({ parameters, paramValues, needed, otherParams, lists, hasQueryLists, listsWait, readingLists, onAnswer, onToggleOthers, onReadLists, onRender, t }: {
  parameters: ElementNode[];
  paramValues: Record<string, ParamValue>;
  /** The parameters the report was missing */
  needed: string[];
  /** The other ones are shown too */
  otherParams: boolean;
  lists: Record<string, ParameterChoices>;
  hasQueryLists: boolean;
  /** The database or the report must first be agreed to */
  listsWait: boolean;
  readingLists: boolean;
  onAnswer: (name: string, value: ParamValue) => void;
  onToggleOthers: () => void;
  onReadLists: () => void;
  onRender: () => void;
  t: Messages;
}) {
  const others = parameters.filter((p) => !needed.includes(p.name || ''));
  /** No list to show: it was not agreed to, or its query fails. The value is then written, except several of them, which stay to be unticked. */
  const withoutList = (p: ElementNode) => !!p.list && (!!lists[p.name || '']?.error || (listsWait && !lists[p.name || '']));
  const paramField = (p: ElementNode) => (
    <Field
      key={p.id}
      inline
      label={<span title={p.promptText || p.name || ''}>{p.name}{p.isRequired ? ' *' : ''}</span>}
      hint={p.list ? listProblem(lists[p.name || '']) : undefined}
    >
      {(id) => p.choices?.length || (p.list && !withoutList(p)) || (p.multiple && allAnswers(paramValues[p.name || '']).length > 1) ? (
        <ListAnswer
          id={id}
          name={p.promptText || p.name || ''}
          multiple={!!p.multiple}
          choices={p.choices ?? []}
          read={p.list && !withoutList(p) ? lists[p.name || ''] : undefined}
          reading={!!p.list && !withoutList(p) && (readingLists || !lists[p.name || ''])}
          value={paramValues[p.name || '']}
          missing={needed.includes(p.name || '') && !paramValues[p.name || '']}
          onChange={(value) => onAnswer(p.name || '', value)}
        />
      ) : (
        <ParamInput
          id={id}
          secret={isSecret(p)}
          value={oneAnswer(paramValues[p.name || ''])}
          onChange={(text) => onAnswer(p.name || '', text)}
          placeholder={p.dataType || 'value'}
          missing={needed.includes(p.name || '') && !paramValues[p.name || '']}
          t={t}
        />
      )}
    </Field>
  );
  const paramFields = (list: ElementNode[]) => byGroup(list).map((g) => (
    g.id == null ? g.params.map(paramField) : (
      <fieldset key={`${g.id}-${g.params[0].id}`} className="flex min-w-0 flex-col gap-2 border-l-2 border-border pl-2">
        <legend className="float-left mb-1 text-detail font-medium text-muted-foreground">{g.label}</legend>
        {g.params.map(paramField)}
      </fieldset>
    )
  ));
  return (
    <form
      className="flex max-h-[70%] shrink-0 flex-col border-b border-border bg-background"
      onSubmit={(e) => {
        e.preventDefault();
        onRender();
      }}
    >
      <div className="flex min-h-0 flex-col gap-2 overflow-auto p-3 pb-2">
        {listsWait && hasQueryLists && (
          <InlineAlert tone="warning" title={parameterText().listsWait} actions={<Button variant="outline" size="sm" onClick={() => onReadLists()}>{parameterText().readLists}</Button>} />
        )}
        {needed.length > 0 && (
          <>
            <InlineAlert tone="warning" title={needed.length === 1 ? t.paramsToFillOne : t.paramsToFill.replace('{n}', String(needed.length))}>
              {t.paramsToFillHint}
            </InlineAlert>
            {paramFields(parameters.filter((p) => needed.includes(p.name || '')))}
            {others.length > 0 && (
              <button
                type="button"
                aria-expanded={otherParams}
                onClick={() => onToggleOthers()}
                className={cn('flex h-7 cursor-pointer items-center gap-1 self-start rounded-control pr-2 text-dense text-link hover:bg-fill', FOCUS_RING)}
              >
                {otherParams ? <ChevronDown aria-hidden className="size-3.5" /> : <ChevronRight aria-hidden className="size-3.5" />}
                {others.length === 1 ? t.paramsOtherOne : t.paramsOther.replace('{n}', String(others.length))}
              </button>
            )}
          </>
        )}
        {(needed.length === 0 || otherParams) && paramFields(others)}
      </div>
      <div className="flex shrink-0 justify-end px-3 pb-2 pt-1">
        <Button type="submit" variant={needed.length ? 'primary' : 'outline'} size="sm">
          {t.applyAndRender}
        </Button>
      </div>
    </form>
  );
}
