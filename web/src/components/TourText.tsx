/** Backticks mark the exact label or field name to look for in the interface. */
export function TourText({ children }: { children: string }) {
  return children.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith('`') ? (
      <code key={i} className="rounded bg-fill px-1 py-0.5 font-mono text-[0.95em] font-medium text-foreground">{part.slice(1, -1)}</code>
    ) : part,
  );
}
