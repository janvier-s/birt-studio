import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

/** A short list that scrolls: its last line fades while there is more below */
export function MoreBelow({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const look = () => {
    const el = box.current;
    if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 4);
  };
  useEffect(() => {
    const watch = new ResizeObserver(look);
    watch.observe(box.current!);
    watch.observe(box.current!.firstElementChild!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} onScroll={look} className={cn('max-h-24 overflow-y-auto', more && '[mask-image:linear-gradient(to_bottom,black_60%,transparent)]')}>
      <div className="px-1 pb-1 pt-0.5">{children}</div>
    </div>
  );
}
