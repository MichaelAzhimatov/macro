// 6.1 app entry — loads saved data and mounts the two-page shell
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { localStore } from './0-core/0.2-storage-sync/index';
import './6-app/6.0-design/tokens.css';
import { Flag, Heading } from './6-app/6.0-design/index';
import { LogBox } from './6-app/6.2-log-box/index';
import { HomePage } from './6-app/6.3-home-page/index';
import { TwoPages } from './6-app/6.1-two-page-swipe/index';
import { createApp } from './6-app/6.5-app-state/index';

const app = createApp(localStore());
let goTo: (page: number) => void = () => {};

function Home() {
  const [s, setS] = useState(app.snapshot());
  return (
    <>
      {s.problems.length > 0 && <Flag>Some saved data couldn't be read — a copy was kept.</Flag>}
      <HomePage {...s} goal="" onWorkout={() => goTo(1)}
        logBox={<LogBox table={s.table} onLog={(m) => { app.logMeal(m); setS(app.snapshot()); }} />} />
    </>
  );
}

render(<TwoPages home={<Home />} workout={<Heading>Workout</Heading>} onReady={(g) => (goTo = g)} />, document.getElementById('app')!);
