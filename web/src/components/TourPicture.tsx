import type { ReactNode } from 'react';
import { cn } from '../lib/cn';
import type { TourId, TourTopic } from '../lib/tours';

/** The one colour of the pictures of a topic. Whole class names: Tailwind reads them here. */
export const TOPIC_COLOR: Record<TourTopic, string> = {
  basics: '[--tint:var(--kind-layout)]',
  data: '[--tint:var(--kind-data)]',
  ai: '[--tint:var(--kind-text)]',
  expert: '[--tint:var(--kind-media)]',
};

const TINT = 'var(--tint)';
const INK = 'color-mix(in srgb, var(--muted-foreground) 45%, transparent)';
const PALE = 'color-mix(in srgb, var(--tint) 22%, transparent)';

/** A sheet, a window or a card */
const Box = ({ x, y, w, h, r = 4 }: { x: number; y: number; w: number; h: number; r?: number }) => <rect x={x} y={y} width={w} height={h} rx={r} fill="var(--raised)" stroke="var(--border)" />;
/** A line of text, or a block when `h` is given */
const Bar = ({ x, y, w, h = 4, fill = INK }: { x: number; y: number; w: number; h?: number; fill?: string }) => <rect x={x} y={y} width={w} height={h} rx={Math.min(2, h / 2)} fill={fill} />;
const Tick = ({ x, y }: { x: number; y: number }) => <path d={`M${x} ${y}l3 3 5.5-6`} fill="none" stroke={TINT} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />;
const Line = ({ d }: { d: string }) => <path d={d} fill="none" stroke={INK} strokeWidth={1.5} strokeLinecap="round" />;
const Spark = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => <path d="M0-8C1-2 2-1 8 0 2 1 1 2 0 8-1 2-2 1-8 0-2-1-1-2 0-8Z" transform={`translate(${x} ${y}) scale(${s})`} fill={TINT} />;
const Word = ({ x, y, children }: { x: number; y: number; children: string }) => <text x={x} y={y} fill={TINT} fontSize={11} fontWeight={600} fontFamily="var(--font-mono)">{children}</text>;

/** What each tour is about, as a small drawing of the app at work */
const PICTURES: Record<TourId, ReactNode> = {
  start: (
    <>
      <Box x={38} y={12} w={124} h={64} r={6} />
      <Line d="M38 24h124M68 24v52M122 24v52" />
      <Bar x={134} y={16} w={20} fill={TINT} />
      <Bar x={44} y={31} w={18} /><Bar x={44} y={39} w={14} /><Bar x={44} y={47} w={16} />
      <Bar x={76} y={31} w={26} h={6} fill={TINT} /><Bar x={76} y={43} w={38} /><Bar x={76} y={51} w={38} /><Bar x={76} y={59} w={24} />
      <Bar x={129} y={31} w={26} h={36} fill={PALE} />
    </>
  ),
  layout: (
    <>
      <Box x={66} y={8} w={68} h={72} />
      <Bar x={72} y={14} w={56} h={10} fill={TINT} />
      <Bar x={72} y={29} w={26} h={16} fill={PALE} /><Bar x={102} y={29} w={26} h={16} fill={PALE} />
      <Bar x={72} y={51} w={56} /><Bar x={72} y={59} w={56} />
      <Bar x={94} y={71} w={12} fill={TINT} />
    </>
  ),
  properties: (
    <>
      <Box x={48} y={12} w={104} h={62} r={6} />
      {[[25, 118], [42, 92], [59, 130]].map(([y, x]) => (
        <g key={y}>
          <Bar x={58} y={y} w={16} />
          <Bar x={84} y={y + 0.5} w={58} h={3} />
          <Bar x={84} y={y + 0.5} w={x - 84} h={3} fill={TINT} />
          <circle cx={x} cy={y + 2} r={5} fill="var(--raised)" stroke={TINT} strokeWidth={2} />
        </g>
      ))}
    </>
  ),
  pdf: (
    <>
      <Box x={62} y={8} w={58} h={72} />
      <Bar x={70} y={17} w={24} h={6} /><Bar x={70} y={30} w={42} /><Bar x={70} y={38} w={34} />
      <Bar x={68} y={45} w={46} h={9} fill={PALE} /><Bar x={70} y={47.5} w={40} fill={TINT} />
      <Bar x={70} y={60} w={42} /><Bar x={70} y={68} w={28} />
      <Line d="M116 49h14" />
      <rect x={130} y={38} width={34} height={22} rx={5} fill={TINT} />
      <Bar x={136} y={45} w={22} h={3} fill="var(--background)" /><Bar x={136} y={51} w={14} h={3} fill="var(--background)" />
    </>
  ),
  versions: (
    <>
      <Line d="M34 68h132" />
      {[34, 78, 122].map((x, i) => (
        <g key={x} opacity={i === 2 ? 1 : 0.6 + i * 0.15}>
          <Box x={x} y={10} w={36} h={46} />
          <Bar x={x + 6} y={17} w={16} h={5} fill={i === 2 ? TINT : INK} /><Bar x={x + 6} y={28} w={24} /><Bar x={x + 6} y={36} w={24} />
          {i > 0 && <Bar x={x + 6} y={44} w={i * 12} fill={i === 2 ? TINT : INK} />}
        </g>
      ))}
      {[52, 96].map((x) => <circle key={x} cx={x} cy={68} r={4} fill="var(--raised)" stroke={INK} strokeWidth={1.5} />)}
      <circle cx={140} cy={68} r={5} fill={TINT} />
    </>
  ),
  data: (
    <>
      <path d="M30 24v38c0 5 9 9 20 9s20-4 20-9V24" fill={PALE} stroke={TINT} strokeWidth={1.5} />
      <ellipse cx={50} cy={24} rx={20} ry={8} fill="var(--raised)" stroke={TINT} strokeWidth={1.5} />
      <path d="M30 43c0 5 9 9 20 9s20-4 20-9" fill="none" stroke={TINT} strokeWidth={1.5} />
      <Line d="M76 44h18m-5-5 5 5-5 5" />
      <Box x={102} y={14} w={70} h={58} />
      <Bar x={108} y={20} w={16} fill={TINT} /><Bar x={129} y={20} w={16} fill={TINT} /><Bar x={150} y={20} w={16} fill={TINT} />
      {[32, 42, 52, 62].map((y) => <g key={y}><Bar x={108} y={y} w={14} /><Bar x={129} y={y} w={11} /><Bar x={150} y={y} w={15} /></g>)}
    </>
  ),
  tables: (
    <>
      <Box x={44} y={8} w={112} h={70} />
      {[[14, 22], [46, 30]].map(([y, w]) => (
        <g key={y}>
          <Bar x={52} y={y} w={w} h={5} fill={TINT} />
          <Bar x={60} y={y + 10} w={34} /><Bar x={132} y={y + 10} w={16} />
          <Bar x={60} y={y + 18} w={26} /><Bar x={136} y={y + 18} w={12} />
          {y === 14 && <Bar x={48} y={38.5} w={104} h={1} />}
        </g>
      ))}
      <rect x={122} y={62} width={44} height={16} rx={5} fill={TINT} />
      <text x={144} y={73.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--background)">Σ 480</text>
    </>
  ),
  rules: (
    <>
      <Box x={40} y={10} w={120} h={66} />
      <Bar x={50} y={20} w={46} /><Bar x={134} y={20} w={16} />
      <rect x={44} y={29} width={112} height={14} rx={3} fill={PALE} /><Bar x={50} y={34} w={38} fill={TINT} /><Bar x={128} y={34} w={22} fill={TINT} />
      <rect x={48} y={47.5} width={104} height={9} rx={3} fill="none" stroke={INK} strokeDasharray="3 3" />
      <Bar x={50} y={64} w={30} /><Bar x={138} y={64} w={12} />
    </>
  ),
  scripts: (
    <>
      <Box x={24} y={26} w={84} h={34} r={8} />
      <Word x={35} y={47}>qté × prix</Word>
      <Line d="M114 43h16m-5-5 5 5-5 5" />
      <rect x={138} y={29} width={36} height={28} rx={6} fill={TINT} />
      <text x={156} y={47} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--background)">240</text>
    </>
  ),
  ai: (
    <>
      <rect x={92} y={12} width={76} height={22} rx={9} fill={PALE} />
      <Bar x={102} y={18} w={54} fill={TINT} /><Bar x={102} y={25} w={34} fill={TINT} />
      <Box x={48} y={42} w={92} h={32} r={9} />
      <Bar x={58} y={50} w={70} /><Bar x={58} y={57.5} w={58} /><Bar x={58} y={65} w={38} />
      <Spark x={34} y={56} s={1.2} />
    </>
  ),
  aiBulk: (
    <>
      <Box x={62} y={8} w={100} h={70} />
      {[18, 32, 46, 60].map((y, i) => <g key={y}><Tick x={71} y={y + 3} /><Bar x={88} y={y} w={[58, 44, 62, 36][i]} /></g>)}
      <Spark x={42} y={34} s={1.4} /><Spark x={30} y={54} s={0.7} />
    </>
  ),
  aiPro: (
    <>
      <Line d="M62 43h20M82 43c14 0 8-24 24-24M82 43h24M82 43c14 0 8 24 24 24" />
      <circle cx={46} cy={43} r={17} fill={PALE} /><Spark x={46} y={43} s={1.2} />
      {[19, 43, 67].map((y, i) => (
        <g key={y}><Box x={108} y={y - 9} w={62} h={18} r={5} /><Bar x={116} y={y - 2} w={[28, 22, 32][i]} />{i < 2 ? <Tick x={155} y={y} /> : <circle cx={159} cy={y} r={3.5} fill="none" stroke={INK} strokeWidth={1.5} />}</g>
      ))}
    </>
  ),
  terminal: (
    <>
      <Box x={36} y={10} w={128} h={66} r={6} />
      <Line d="M46 21l5 4-5 4" /><Bar x={57} y={23} w={48} fill={TINT} />
      <Bar x={46} y={36} w={72} /><Bar x={46} y={44} w={56} /><Bar x={46} y={52} w={64} />
      <Line d="M46 62l5 4-5 4" /><Bar x={57} y={61} w={5} h={10} fill={TINT} />
    </>
  ),
  git: (
    <>
      <Line d="M34 58h132M62 58c18 0 14-30 32-30h30c18 0 14 30 32 30" />
      {[[48, 58], [100, 28], [124, 28], [156, 58]].map(([x, y], i) => (
        <g key={x}><Box x={x - 7} y={y - 7} w={14} h={14} r={7} /><Bar x={x - 3} y={y - 3} w={6} h={6} fill={i === 3 ? TINT : INK} /></g>
      ))}
      <Bar x={88} y={12} w={48} /><Bar x={40} y={72} w={20} /><Bar x={140} y={72} w={32} fill={TINT} />
    </>
  ),
  code: (
    <>
      <Box x={36} y={10} w={128} h={66} r={6} />
      <Word x={46} y={27}>{'<table>'}</Word>
      <Bar x={58} y={35} w={26} fill={TINT} /><Bar x={88} y={35} w={42} />
      <Bar x={58} y={44} w={18} fill={TINT} /><Bar x={80} y={44} w={60} />
      <Bar x={58} y={53} w={30} fill={TINT} /><Bar x={92} y={53} w={26} />
      <Word x={46} y={70}>{'</table>'}</Word>
    </>
  ),
  axelor: (
    <>
      <Box x={36} y={10} w={48} h={66} />
      <Bar x={43} y={18} w={20} h={5} /><Bar x={43} y={30} w={34} /><Bar x={43} y={38} w={28} /><Bar x={43} y={46} w={34} /><Bar x={43} y={54} w={22} />
      <Line d="M91 43h16m-5-5 5 5-5 5" />
      {[14, 35, 56].map((y) => <g key={y}><Box x={114} y={y} w={54} h={17} r={4} /><Tick x={120} y={y + 9} /><Bar x={136} y={y + 6.5} w={24} /></g>)}
    </>
  ),
};

export function TourPicture({ id, className }: { id: TourId; className?: string }) {
  return (
    <span aria-hidden className={cn('block w-full rounded-control bg-fill/60', className)}>
      <svg viewBox="0 0 200 86" className="mx-auto block h-24 w-full">{PICTURES[id]}</svg>
    </span>
  );
}
