// 6.1 two-page-swipe — Home and Workout side by side; swipe or tap a tab; both stay mounted
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { Button } from '../6.0-design';
import { pageIndex } from './page-index';

const NAMES = ['Home', 'Workout'];

interface Props { home: ComponentChildren; workout: ComponentChildren; onReady?: (goTo: (page: number) => void) => void }

export function TwoPages({ home, workout, onReady }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);   // memory only: always opens on Home
  const show = (i: number) => box.current?.scrollTo({ left: i * box.current.clientWidth, behavior: 'smooth' });
  onReady?.(show);   // lets the app switch pages (e.g. the Workout card)
  return (
    <>
      <div
        class="pages"
        ref={box}
        onScroll={(e) => setAt(pageIndex(e.currentTarget.scrollLeft, e.currentTarget.clientWidth, NAMES.length))}
      >
        <div class="page">{home}</div>
        <div class="page">{workout}</div>
      </div>
      <nav class="tabs">
        {NAMES.map((name, i) => (
          <Button key={name} ghost={i !== at} onTap={() => show(i)}>{name}</Button>
        ))}
      </nav>
    </>
  );
}
