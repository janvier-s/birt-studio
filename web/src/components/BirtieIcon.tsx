import { cn } from '../lib/cn';

/** Birtie's head, the tour guide, drawn simply so that it reads at the size of a menu icon */
export function BirtieIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className={cn(className)}>
      {/* An edge on a selected row, which may have the colour of the skin */}
      <path className="in-aria-[current=page]:stroke-primary-foreground" strokeWidth="1.500" style={{ fill: 'var(--birtie-skin, #2667f4)' }} d="M1.500 17.500Q1.500 13 3.800 10.500C1.800 7 3.500 2.500 8 2.500Q11 2.500 12.300 5.500Q13.500 3.500 16.500 3.500C20.500 3.500 22.500 7.500 20.500 10.800Q22.500 13.500 22.500 17.500Q22 22 17 22H7Q2 22 1.500 17.500Z" />
      <circle cx="7.800" cy="8" r="3.700" style={{ fill: 'var(--birtie-eyes, white)' }} />
      <circle cx="16.400" cy="8.500" r="3.100" style={{ fill: 'var(--birtie-eyes, white)' }} />
      <circle cx="8.800" cy="7.300" r="2" style={{ fill: 'var(--birtie-ink, #0f1a3a)' }} />
      <circle cx="17.1" cy="7.9" r="1.700" style={{ fill: 'var(--birtie-ink, #0f1a3a)' }} />
      <path d="M8.500 15.500Q12 18.800 15.500 15.500" fill="none" style={{ stroke: 'var(--birtie-ink, #0f1a3a)' }} strokeWidth="1.700" strokeLinecap="round" />
    </svg>
  );
}
