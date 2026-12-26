import { useState, type CSSProperties, type ReactNode } from 'react';

// The picture of index.html, shown before this code is loaded: kept, so that it is drawn in one place only
const picture = document.querySelector('.splash-frog')?.outerHTML ?? '';

/** Birtie looks around, then watches a firefly, while BIRT starts. */
export function Splash({ label }: { label: ReactNode }) {
  // The picture starts over when this code draws it: its clock goes on from the opening of the page
  const [elapsed] = useState(() => `${Math.round(performance.now())}ms`);
  return (
    <div className="splash" style={{ '--elapsed': elapsed } as CSSProperties}>
      <div aria-hidden dangerouslySetInnerHTML={{ __html: picture }} />
      <p className="splash-name">BIRT Studio</p>
      <p role="status" className="splash-text">{label}</p>
    </div>
  );
}
