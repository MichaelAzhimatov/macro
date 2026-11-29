// 6.4 workout-page — "How to do it": the exercise's steps from the library, fetched the first time they are opened
import { useEffect, useState } from 'preact/hooks';
import { instructionsFor } from '../../2-training/2.1-exercise-library/index';
import { Block, Button, Note } from '../6.0-design/index';

export function HowTo({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [steps, setSteps] = useState<string[] | 'failed' | null>(null);
  useEffect(() => { setOpen(false); setSteps(null); }, [id]);
  const toggle = () => { if (steps === 'failed') setSteps(null); setOpen(!open); };   // reopening after a failure tries again
  useEffect(() => {
    if (!open || steps) return;
    let live = true;
    instructionsFor(id).then((s) => { if (live) setSteps(s); }, () => { if (live) setSteps('failed'); });
    return () => { live = false; };
  }, [open, id, steps]);
  return (
    <Block>
      <Button ghost onTap={toggle}>{open ? 'Hide how to' : 'How to do it'}</Button>
      {open && !steps && <Note>Loading…</Note>}
      {open && steps === 'failed' && <Note>Couldn't load instructions — check your connection.</Note>}
      {open && Array.isArray(steps) && steps.length === 0 && <Note>No instructions for this exercise.</Note>}
      {open && Array.isArray(steps) && steps.map((s, i) => <Note key={i}>{`${i + 1}. ${s}`}</Note>)}
    </Block>
  );
}
