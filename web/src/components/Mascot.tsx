import { useEffect, useId, useRef } from 'react';
import { cn } from '../lib/cn';

const REDUCED = '(prefers-reduced-motion: reduce)';
const EYES = [
  { x: 40, y: 31, r: 18 },
  { x: 89, y: 33, r: 14 },
];

/** Closes the eyes now and then, never at a regular pace, and sometimes twice in a row */
function useBlink() {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const reduced = window.matchMedia(REDUCED);
    let timer = 0;
    const wait = (ms: number, then: () => void) => { timer = window.setTimeout(then, ms); };
    const blink = (again: boolean) => {
      ref.current?.setAttribute('data-blink', '');
      wait(120, () => {
        ref.current?.removeAttribute('data-blink');
        if (again) wait(200, () => blink(false));
        else rest();
      });
    };
    const rest = () => wait(2800 + Math.random() * 5200, () => blink(Math.random() < 0.15));
    const start = () => {
      window.clearTimeout(timer);
      ref.current?.removeAttribute('data-blink');
      if (!reduced.matches) rest();
    };
    start();
    reduced.addEventListener('change', start);
    return () => {
      window.clearTimeout(timer);
      reduced.removeEventListener('change', start);
    };
  }, []);
  return ref;
}

/**
 * The BIRT Studio frog, drawn as in docs/design/icon/peek/chat-frog.svg.
 * Each part has its own group (`data-part`), so that the guided tours can move it later.
 */
export function Mascot({ className }: { className?: string }) {
  const ref = useBlink();
  // Several chats can show the frog at once: each needs its own ids
  const id = `frog${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg ref={ref} aria-hidden viewBox="0 0 128 110" className={cn('mascot', className)}>
      <defs>
        {/* From the bottom to the top of the body: the eyelids take the colour around them */}
        <linearGradient id={`${id}-face`} gradientUnits="userSpaceOnUse" x1="0" y1="102" x2="0" y2="1.976">
          <stop stopColor="#1552d6" />
          <stop offset=".52" stopColor="#2667f4" />
          <stop offset="1" stopColor="#508fff" />
        </linearGradient>
        {EYES.map((eye, i) => (
          <clipPath key={eye.x} id={`${id}-eye${i}`}><circle cx={eye.x} cy={eye.y} r={eye.r + 0.5} /></clipPath>
        ))}
      </defs>
      <g data-part="feet" fill="#1342a0">
        <ellipse cx="22" cy="99" rx="18" ry="8" />
        <ellipse cx="106" cy="99" rx="18" ry="8" />
      </g>
      <path data-part="body" d="M8 80Q8 58 16 43A27 27 0 1 1 66 27A23 23 0 1 1 110 43Q121 60 120 80Q119 102 94 102H33Q8 102 8 80Z" fill={`url(#${id}-face)`} />
      <g data-part="eyes">
        {EYES.map((eye) => <circle key={eye.x} cx={eye.x} cy={eye.y} r={eye.r} fill="white" />)}
        <g data-part="pupils" fill="#0f1a3a">
          <circle cx="45" cy="27" r="9" />
          <circle cx="93" cy="30" r="7" />
        </g>
        {EYES.map(({ x, y, r }, i) => (
          <g key={x} clipPath={`url(#${id}-eye${i})`}>
            <g className="mascot-lid">
              <circle cx={x} cy={y} r={r + 1} fill={`url(#${id}-face)`} />
              <path d={`M${x - r * 0.62} ${y + r * 0.3}Q${x} ${y + r * 0.8} ${x + r * 0.62} ${y + r * 0.3}`} fill="none" stroke="#0f1a3a" strokeWidth="3" strokeLinecap="round" />
            </g>
          </g>
        ))}
      </g>
      <path data-part="mouth" d="M54 62Q64 71 75 62" fill="none" stroke="#0f1a3a" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
