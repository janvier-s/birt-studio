import { useEffect, useRef, useState } from 'react';
import { Columns3, Eye, KeyRound, RefreshCw, Search, Table2 } from 'lucide-react';
import { api, type SavedConnection } from '../api';
import type { Messages } from '../i18n';
import type { DatabaseSchema, DatabaseTable, ElementNode } from '../types';
import { cn } from '../lib/cn';
import { fill } from '../lib/data-text';
import { comfortText } from '../lib/data-comfort-text';
import { insertInQuery, sqlName, sqlTable, starterQuery } from '../lib/sql-names';
import { currentReportIdentity } from '../lib/page-key';
import { askTrust, type TrustIdentity } from '../lib/trust';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Field, Input } from './ui/field';
import { IconButton } from './ui/icon-button';
import { InlineAlert } from './ui/inline-alert';
import { Select } from './ui/select';
import { TreeRow } from './ui/tree-row';

/** More rows than this make the window slow, and nobody reads them */
const MOST_ROWS = 300;
const keyOf = (table: DatabaseTable) => `${table.schema ?? ''}.${table.name}`;

/** The tables of a database and their columns. A click writes the name in the open query, or copies it. */
export function DbSchemaBrowser({ source, t, className }: { source: ElementNode; t: Messages; className?: string }) {
  const text = comfortText().schema;
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [problem, setProblem] = useState<{ code: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(true);
  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [saved, setSaved] = useState<SavedConnection[]>([]);
  const [connectionId, setConnectionId] = useState('');
  const [note, setNote] = useState('');
  const run = useRef(0);
  const q = search.trim().toLowerCase();
  // Only a part of a huge database is here: the search goes to the database
  const [partial, setPartial] = useState(false);
  const asked = partial ? search.trim() : '';

  const failed = (e: unknown, again: () => void, trustOrigin: TrustIdentity) => {
    const mine = run.current;
    askTrust(e, () => { if (mine === run.current) again(); }, trustOrigin);
    const { code = 'FAILED', message = String(e) } = e as { code?: string; message?: string };
    setProblem({ code, detail: message });
  };

  async function load() {
    const mine = ++run.current;
    const trustOrigin = currentReportIdentity();
    setBusy(true);
    setProblem(null);
    try {
      const got = await api.databaseSchema(source.id, { search: asked || undefined, connectionId: connectionId || undefined });
      if (mine !== run.current) return;
      if (got.ok) {
        setSchema(got);
        if (got.truncated) setPartial(true);
      } else {
        setSchema(null);
        setProblem({ code: got.code, detail: got.detail || got.error });
        api.connections().then((all) => mine === run.current && setSaved(all.connections), () => {});
      }
    } catch (e) {
      if (mine === run.current) failed(e, () => void load(), trustOrigin);
    } finally {
      if (mine === run.current) setBusy(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(), asked ? 300 : 0);
    return () => {
      clearTimeout(timer);
      run.current++;
    };
  }, [source.id, connectionId, asked]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 2500);
    return () => clearTimeout(timer);
  }, [note]);

  /** The columns of a big database come one table at a time */
  async function withColumns(table: DatabaseTable): Promise<DatabaseTable | null> {
    if (table.columns) return table;
    const mine = run.current;
    const trustOrigin = currentReportIdentity();
    try {
      const got = await api.databaseSchema(source.id, { table: table.name, schema: table.schema ?? undefined, connectionId: connectionId || undefined });
      if (mine !== run.current) return null;
      if (!got.ok) {
        setProblem({ code: got.code, detail: got.detail || got.error });
        return null;
      }
      const full = { ...table, columns: got.tables[0]?.columns ?? [] };
      setSchema((prev) => prev && { ...prev, tables: prev.tables.map((one) => (keyOf(one) === keyOf(table) ? full : one)) });
      return full;
    } catch (e) {
      if (mine === run.current) failed(e, () => void withColumns(table), trustOrigin);
      return null;
    }
  }

  async function use(value: string) {
    const mine = run.current;
    const short = value.replace(/\s+/g, ' ');
    if (insertInQuery(source.name ?? '', value)) return setNote(fill(text.inserted, { text: short }));
    try {
      await navigator.clipboard.writeText(value);
      if (mine === run.current) setNote(fill(text.copied, { text: short }));
    } catch {
      if (mine === run.current) setNote(text.notCopied);
    }
  }

  function toggle(table: DatabaseTable, open: boolean) {
    setOpened((prev) => ({ ...prev, [keyOf(table)]: open }));
    if (open) void withColumns(table);
  }

  const hasColumn = (table: DatabaseTable) => table.columns?.some((c) => c.name.toLowerCase().includes(q));
  const found = (schema?.tables ?? []).filter((table) => !q || table.name.toLowerCase().includes(q) || hasColumn(table));
  const shown = found.slice(0, MOST_ROWS);
  const several = (schema?.schemas.length ?? 0) > 1;
  const known = problem && (text.problems[problem.code] ?? t.data.connection.problems[problem.code as keyof typeof t.data.connection.problems]);

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="flex shrink-0 items-center gap-1 p-2">
        <div className="relative min-w-0 flex-1">
          <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={text.search} aria-label={text.search} className="pl-8" />
        </div>
        <IconButton label={text.refresh} disabled={busy} onClick={() => void load()}>
          <RefreshCw aria-hidden className={cn(busy && 'animate-spin')} />
        </IconButton>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-2">
        {problem && (
          <div className="flex flex-col gap-2 px-2">
            <InlineAlert title={known ?? problem.detail} actions={<Button variant="outline" size="sm" onClick={() => void load()}>{text.retry}</Button>}>
              {known && problem.detail && !text.problems[problem.code] && <span className="font-mono text-detail">{problem.detail}</span>}
            </InlineAlert>
            {saved.length > 0 && problem.code !== 'NOT_JDBC' && (
              <Field label={text.saved}>
                {(id) => (
                  <Select id={id} value={connectionId} onChange={(e) => setConnectionId(e.target.value)}>
                    <option value="">{text.chooseSaved}</option>
                    {saved.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                )}
              </Field>
            )}
          </div>
        )}
        {busy && !schema && !problem && <p role="status" className="px-3 py-1 text-detail text-muted-foreground">{text.loading}</p>}
        {schema && found.length === 0 && !busy && <p className="px-3 py-1 text-detail italic text-muted-foreground">{q ? text.noMatch : text.none}</p>}
        {schema && (
          <div role="tree" aria-label={text.drawer} className="space-y-px">
            {shown.map((table, i) => {
              const open = opened[keyOf(table)] ?? (!!q && !table.name.toLowerCase().includes(q));
              return (
                <div key={keyOf(table)}>
                  <TreeRow
                    depth={0}
                    tabIndex={i === 0 ? 0 : -1}
                    expanded={open}
                    onToggle={() => toggle(table, !open)}
                    icon={table.type === 'VIEW' ? <Eye className="text-kind-data" /> : <Table2 className="text-kind-data" />}
                    label={table.name}
                    title={sqlTable(table, schema)}
                    onClick={() => void use(sqlTable(table, schema))}
                    meta={
                      <span className="flex items-center gap-1.5">
                        {several && table.schema}
                        {table.type === 'VIEW' && <span className="font-sans">{text.view}</span>}
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-5 px-1.5 font-mono text-detail"
                          title={fill(text.selectHint, { name: table.name })}
                          aria-label={fill(text.selectHint, { name: table.name })}
                          onKeyDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            void withColumns(table).then((full) => full && use(starterQuery(full, schema)));
                          }}
                        >
                          SELECT
                        </Button>
                      </span>
                    }
                  />
                  {open && (
                    <div role="group" className="space-y-px pt-px">
                      {!table.columns && <p className="pl-9 text-detail text-muted-foreground">{text.loading}</p>}
                      {table.columns?.length === 0 && <p className="pl-9 text-detail italic text-muted-foreground">{text.noColumns}</p>}
                      {table.columns?.map((column) => (
                        <TreeRow
                          key={column.name}
                          depth={1}
                          icon={column.primaryKey ? <KeyRound className="text-warning" /> : <Columns3 className="text-muted-foreground" />}
                          label={column.name}
                          title={[column.name, column.typeName, column.primaryKey ? text.key : !column.nullable && text.required].filter(Boolean).join(' · ')}
                          onClick={() => void use(sqlName(column.name, schema))}
                          meta={
                            <span className="flex items-center gap-1.5">
                              {column.primaryKey && <span title={text.key} className="font-sans font-semibold text-warning">PK</span>}
                              {column.typeName}
                            </span>
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {schema && (found.length > MOST_ROWS || schema.truncated) && <p className="px-3 py-1 text-detail text-muted-foreground">{text.more}</p>}
      </div>

      <p role="status" className="shrink-0 truncate border-t border-border px-3 py-1.5 text-detail text-muted-foreground" title={note || text.use}>
        {note ? <span className="text-success">{note}</span> : text.use}
      </p>
    </div>
  );
}

export function DbSchemaDialog({ source, t, onClose }: { source: ElementNode; t: Messages; onClose: () => void }) {
  return (
    <Dialog title={`${comfortText().schema.browse} · ${source.name ?? ''}`} closeLabel={t.closeDialog} onClose={onClose} className="max-w-xl">
      <DbSchemaBrowser source={source} t={t} className="-m-4 h-[60vh]" />
    </Dialog>
  );
}
