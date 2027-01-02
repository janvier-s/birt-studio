import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { colorHex } from '../../lib/format';
import { hexToHsv, hsvToHex, type Hsv } from '../../lib/color-space';
import { cn, FOCUS_RING } from '../../lib/cn';
import { Button } from './button';
import { Input } from './field';
import { Popover } from './popover';

const PRESETS = [
  '#000000', '#ffffff', '#808080', '#c0c0c0', '#f5f5f5', '#e8e8e8',
  '#800000', '#ff0000', '#ff7f00', '#ffd700', '#808000', '#00ff00',
  '#008000', '#008080', '#00ffff', '#000080', '#0000ff', '#800080',
];
const RAINBOW = 'linear-gradient(to right, #ff0000 0%, #ffff00 16.66%, #00ff00 33.33%, #00ffff 50%, #0000ff 66.66%, #ff00ff 83.33%, #ff0000 100%)';
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** A colour button that opens a standard picker, a hex field and a palette. */
export function ColorPicker({ value, label, hexLabel, hueLabel, areaLabel, clearLabel, disabled, showHex = true, className, onCommit }: {
  value: string;
  label: string;
  hexLabel: string;
  hueLabel: string;
  areaLabel: string;
  clearLabel?: string;
  disabled?: boolean;
  showHex?: boolean;
  className?: string;
  onCommit: (hex: string) => void;
}) {
  const hex = colorHex(value);
  const known = /^#[0-9a-f]{6}$/i.test(hex) ? hex : '';
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(known || '#000000'));
  const hsvRef = useRef(hsv);
  hsvRef.current = hsv;
  const [text, setText] = useState(known);
  const [last, setLast] = useState(known);
  if (known !== last) {
    setLast(known);
    setText(known);
    if (known && known.toLowerCase() !== hsvToHex(hsvRef.current).toLowerCase()) {
      const next = hexToHsv(known);
      hsvRef.current = next;
      setHsv(next);
    }
  }
  const current = hsvToHex(hsv);
  const applying = (next: Hsv, commit = false) => {
    const color = hsvToHex(next);
    hsvRef.current = next;
    setHsv(next);
    setText(color);
    if (commit && color.toLowerCase() !== hex.toLowerCase()) onCommit(color);
  };
  const commitText = (raw = text) => {
    const trimmed = raw.trim();
    const next = trimmed ? colorHex(trimmed) : '';
    if (next === hex || (!next && !hex)) return;
    if (!trimmed || /^#[0-9a-f]{6}$/i.test(next)) onCommit(next);
  };
  const commitCurrent = () => {
    const color = hsvToHex(hsvRef.current);
    if (color.toLowerCase() !== hex.toLowerCase()) onCommit(color);
  };

  const area = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const pickArea = (e: PointerEvent<HTMLDivElement>) => {
    const box = area.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    applying({
      h: hsvRef.current.h,
      s: clamp01((e.clientX - box.left) / box.width),
      v: clamp01(1 - (e.clientY - box.top) / box.height),
    });
  };
  const areaKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 0.1 : 0.02;
    const h = hsvRef.current;
    if (e.key === 'ArrowLeft') applying({ ...h, s: clamp01(h.s - step) });
    else if (e.key === 'ArrowRight') applying({ ...h, s: clamp01(h.s + step) });
    else if (e.key === 'ArrowUp') applying({ ...h, v: clamp01(h.v + step) });
    else if (e.key === 'ArrowDown') applying({ ...h, v: clamp01(h.v - step) });
    else return;
    e.preventDefault();
  };

  return (
    <Popover
      label={label}
      className={className ?? 'inline-flex shrink-0'}
      button={({ onClick, 'aria-expanded': expanded }) => (
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          aria-expanded={expanded}
          aria-label={label}
          title={label}
          style={{ background: known || 'transparent' }}
          className={cn('size-full cursor-pointer rounded-sm border border-border disabled:cursor-not-allowed disabled:opacity-50', FOCUS_RING)}
        />
      )}
    >
      {(close) => (
        <div className="flex w-48 flex-col gap-2">
          <div
            ref={area}
            data-color-area
            role="slider"
            tabIndex={0}
            aria-label={areaLabel}
            aria-valuetext={current}
            onPointerDown={(e) => {
              dragging.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              pickArea(e);
            }}
            onPointerMove={(e) => dragging.current && pickArea(e)}
            onPointerUp={(e) => {
              if (!dragging.current) return;
              dragging.current = false;
              pickArea(e);
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
              commitCurrent();
            }}
            onPointerCancel={() => { dragging.current = false; }}
            onKeyDown={areaKeys}
            onKeyUp={(e) => { if (e.key.startsWith('Arrow')) commitCurrent(); }}
            style={{ background: `hsl(${hsv.h} 100% 50%)` }}
            className={cn('relative h-28 w-full cursor-crosshair touch-none overflow-hidden rounded-control border border-border', FOCUS_RING)}
          >
            <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to right, #ffffff, transparent)' }} />
            <span aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'linear-gradient(to top, #000000, transparent)' }} />
            <span
              aria-hidden
              className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
              style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: current }}
            />
          </div>
          <label className={cn('relative block h-3 w-full rounded-full focus-within:outline-2 focus-within:outline-solid focus-within:outline-ring', FOCUS_RING)}>
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full" style={{ background: RAINBOW }} />
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow"
              style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }}
            />
            <input
              type="range"
              min="0"
              max="360"
              step="1"
              value={Math.round(hsv.h)}
              aria-label={hueLabel}
              onChange={(e) => applying({ ...hsvRef.current, h: Number(e.target.value) })}
              onPointerUp={commitCurrent}
              onKeyUp={(e) => { if (e.key.startsWith('Arrow')) commitCurrent(); }}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </label>
          {showHex && (
            <div className="flex items-center gap-1.5">
              <span className="size-6 shrink-0 rounded-control border border-border" style={{ background: current || 'transparent' }} />
              <Input
                value={text}
                aria-label={hexLabel}
                placeholder="#RRGGBB"
                onChange={(e) => {
                  setText(e.target.value);
                  const next = colorHex(e.target.value);
                  if (/^#[0-9a-f]{6}$/i.test(next)) {
                    const parsed = hexToHsv(next);
                    hsvRef.current = parsed;
                    setHsv(parsed);
                  }
                }}
                onBlur={() => commitText()}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  commitText();
                  close();
                }}
                className="h-7 w-full font-mono"
              />
            </div>
          )}
          <div role="group" aria-label={label} className="grid grid-cols-6 gap-1">
            {PRESETS.map((color) => (
              <button
                key={color}
                type="button"
                aria-label={color}
                title={color}
                aria-pressed={known.toLowerCase() === color}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onCommit(color);
                  close();
                }}
                style={{ background: color }}
                className={cn('size-5 cursor-pointer rounded border border-border aria-pressed:ring-2 aria-pressed:ring-primary', FOCUS_RING)}
              />
            ))}
          </div>
          {clearLabel && <Button variant="outline" size="sm" onClick={() => { onCommit(''); close(); }}>{clearLabel}</Button>}
        </div>
      )}
    </Popover>
  );
}
