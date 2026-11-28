// 6.1 app entry — loads saved data and mounts the two-page shell
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { localStore } from './0-core/0.2-storage-sync/index';
import './6-app/6.0-design/tokens.css';
import { Flag, Heading } from './6-app/6.0-design/index';
import { LogBox } from './6-app/6.2-log-box/index';
import { HomePage } from './6-app/6.3-home-page/index';
import { TwoPages } from './6-app/6.1-two-page-swipe/index';
import { TodayScreen } from './6-app/6.6-today-screen/index';
import { HealthScreen, ProgressScreen, ReviewScreen } from './6-app/6.8-section-screens/index';
import { createApp } from './6-app/6.5-app-state/index';

const app = createApp(localStore());
let goTo: (page: number) => void = () => {};

function Home() {
  const [s, setS] = useState(app.snapshot());
  const [view, setView] = useState<'cover' | 'today' | 'review' | 'health' | 'progress'>('cover');   // book model: cover, then one level in
  const back = () => setView('cover');
  const change = () => { app.reload(); setS(app.snapshot()); };   // also shows what really is on disk after a refused delete
  useEffect(() => {   // new day or another tab's changes: re-read when the app comes back to the front
    const refresh = () => { if (!document.hidden) { app.reload(); setS(app.snapshot()); } };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, []);
  return (
    <>
      {s.problems.length > 0 && <Flag>Some saved data couldn't be read — a copy was kept.</Flag>}
      {view === 'today' && <TodayScreen snapshot={s} onBack={back}
        onDelete={(i, m) => { const ok = app.deleteMeal(s.today, i, m); change(); return ok; }} onWeigh={(lb) => (app.logWeight(lb), change())} />}
      {view === 'review' && <ReviewScreen items={s.review} onBack={back} />}
      {view === 'health' && <HealthScreen entries={s.health} today={s.today} onBack={back} />}
      {view === 'progress' && <ProgressScreen days={s.days} actions={s.actions} today={s.today} onBack={back} />}
      {view === 'cover' && (
        <HomePage {...s} goal="" onWorkout={() => goTo(1)} onToday={() => setView('today')} onReview={() => setView('review')}
          onHealth={() => setView('health')} onProgress={() => setView('progress')}
          logBox={<LogBox table={s.table} onLog={(m) => { app.logMeal(m); setS(app.snapshot()); }} />} />
      )}
    </>
  );
}

render(<TwoPages home={<Home />} workout={<Heading>Workout</Heading>} onReady={(g) => (goTo = g)} />, document.getElementById('app')!);
