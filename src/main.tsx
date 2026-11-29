// 6.1 app entry — loads saved data and mounts the two-page shell
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { localStore } from './0-core/0.2-storage-sync/index';
import './6-app/6.0-design/tokens.css';
import { Button, Flag } from './6-app/6.0-design/index';
import { LogBox, frequentMeals } from './6-app/6.2-log-box/index';
import { HomePage } from './6-app/6.3-home-page/index';
import { TwoPages } from './6-app/6.1-two-page-swipe/index';
import { TodayScreen } from './6-app/6.6-today-screen/index';
import { ProgressScreen, ReviewScreen } from './6-app/6.8-section-screens/index';
import { HealthScreen } from './6-app/6.15-health-screen/index';
import { PlanScreen } from './6-app/6.11-routine-editor/index';
import { BuildPlanScreen, homeLine, loadPlan, savePlan } from './6-app/6.16-plan-screen/index';
import { FoodScreen, loadFoodPrefs, saveFoodPrefs } from './6-app/6.17-food-coach/index';
import { MuscleMap, muscleView, plannedMuscleSets, weeklyMuscleSets } from './6-app/6.18-muscle-map/index';
import { setRows } from './3-progress/3.7-workout-sets/index';
import { MyFoods } from './6-app/6.7-my-foods/index';
import { Onboarding } from './6-app/6.9-onboarding/index';
import { RestTimer } from './2-training/2.4-rest-timer/index';
import { WorkoutPage } from './6-app/6.4-workout-page/index';
import { SettingsScreen } from './6-app/6.12-settings-data/index';
import { createApp, DEFAULT_TARGETS } from './6-app/6.5-app-state/index';
import { syncClient } from './0-core/0.5-sync-client/index';
import { createSyncController, loadConfig } from './6-app/6.14-sync-settings/index';
import { validateActions } from './3-progress/3.6-action-items/index';
import { validateHealth } from './3-progress/3.5-health/index';
import { validateReviewItems } from './3-progress/3.4-review-items/index';

const store = localStore();
const app = createApp(store);
const sync = createSyncController({   // auto-sync after changes, once at start and when the app returns to the front; only when a URL and key are set
  app, store, load: () => loadConfig(localStorage),
  make: (cfg) => syncClient({ baseUrl: cfg.url, token: cfg.key, store, lists: { review: validateReviewItems, health: validateHealth, actions: validateActions } }),
});
let goTo: (page: number) => void = () => {};
const listeners = new Set<() => void>();   // both pages re-read the snapshot when either changes data
const refreshAll = () => listeners.forEach((f) => f());
sync.subscribe(refreshAll);   // a finished sync shows what it merged in, and the pill
sync.schedule();
document.addEventListener('visibilitychange', () => { if (!document.hidden) sync.schedule(); });

function Workout() {
  const [s, setS] = useState(app.snapshot());
  useEffect(() => { const f = () => setS(app.snapshot()); listeners.add(f); return () => void listeners.delete(f); }, []);
  return <WorkoutPage snapshot={s} workout={app.workout} onChange={() => { refreshAll(); sync.schedule(); }} onStar={(id) => app.toggleFavourite(id)}
    restTimer={(seconds, dismiss, startedAt) => <RestTimer key={startedAt} seconds={seconds} startedAt={startedAt} onDone={dismiss} />} />;
}

function Home() {
  const [s, setS] = useState(app.snapshot());
  const [view, setView] = useState<'cover' | 'today' | 'review' | 'health' | 'progress' | 'plan' | 'build' | 'food' | 'foods' | 'targets' | 'settings'>('cover');
  const [plan, setPlan] = useState(() => loadPlan(store));
  const [foodPrefs, setFoodPrefs] = useState(() => loadFoodPrefs(store));
  const [prefill, setPrefill] = useState<string | undefined>();   // a food name from the log box's "Not in your foods"   // book model: cover, then one level in
  const back = () => setView('cover');
  const change = () => { app.reload(); refreshAll(); sync.schedule(); };   // also shows what really is on disk after a refused delete
  useEffect(() => { const f = () => setS(app.snapshot()); listeners.add(f); return () => void listeners.delete(f); }, []);
  useEffect(() => {   // new day or another tab's changes: re-read when the app comes back to the front
    const refresh = () => { if (!document.hidden) { app.reload(); setS(app.snapshot()); } };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => { document.removeEventListener('visibilitychange', refresh); window.removeEventListener('focus', refresh); };
  }, []);
  if (!s.targetsSaved || view === 'targets') {   // first run, or reopened from the Log screen
    return (
      <>
        <Onboarding initial={s.profile ?? undefined} onSave={(t, intake) => { app.saveTargets(t, intake); change(); back(); }} />
        {s.targetsSaved
          ? <Button ghost onTap={back}>← Back</Button>
          : <Button ghost onTap={() => { app.saveTargets(DEFAULT_TARGETS); change(); }}>Skip for now — use defaults</Button>}
      </>
    );
  }
  return (
    <>
      {s.problems.length > 0 && <Flag>Some saved data couldn't be read — a copy was kept.</Flag>}
      {view === 'today' && <TodayScreen snapshot={s} onBack={back} onMyFoods={() => setView('foods')} onTargets={() => setView('targets')}
        onDelete={(i, m) => { const ok = app.deleteMeal(s.today, i, m); change(); return ok; }} onWeigh={(lb) => (app.logWeight(lb), change())}
        onLog={(m) => { const ok = app.logMeal(m); refreshAll(); if (ok !== false) sync.schedule(); return ok; }} />}
      {view === 'foods' && (
        <>
          <Button ghost onTap={() => { setPrefill(undefined); setView('today'); }}>← Back</Button>
          <MyFoods foods={[...new Set(s.table.foods.values())]} prefillKey={prefill}
            onSave={(f, old) => { const r = app.saveFood(f, old); change(); return r.error; }}
            onDelete={(k) => { app.deleteFood(k); change(); }} />
        </>
      )}
      {view === 'settings' && <SettingsScreen snapshot={s} app={app} onChange={change} onTargets={() => setView('targets')} onBack={back} sync={{ sync, store, backend: localStorage }} backend={localStorage} />}
      {view === 'review' && <ReviewScreen items={s.review} onBack={back} />}
      {view === 'health' && <HealthScreen snapshot={s} app={app} onChange={change} onBack={back} />}
      {view === 'progress' && <ProgressScreen days={s.days} actions={s.actions} today={s.today} targets={s.targets} lib={s.lib} routines={s.routines} onBack={back}>
        {(() => { const w = weeklyMuscleSets(setRows(s.days, s.lib).rows, s.lib, s.today); return <MuscleMap title="Sets per muscle this week" view={muscleView(w.thisWeek, w.lastWeek, plan?.experience)} />; })()}
      </ProgressScreen>}
      {view === 'plan' && <PlanScreen routines={s.routines} lib={s.lib} onBack={back} onBuild={() => setView('build')} onFood={() => setView('food')}>
        {plan && <MuscleMap title={`Planned sets per muscle: ${plan.title}`} view={muscleView(plannedMuscleSets(plan.schedule, s.routines, s.lib), null, plan.experience, 'planned a week')} />}
      </PlanScreen>}
      {view === 'food' && <FoodScreen snapshot={s} prefs={foodPrefs} onPrefs={(p) => { saveFoodPrefs(store, p); setFoodPrefs(p); }} onBack={() => setView('plan')}
        onLog={(m) => { const saved = app.logMeal(m); refreshAll(); if (saved !== false) sync.schedule(); return saved; }}
        onApply={(t) => { app.saveTargets(t, s.profile ?? undefined); change(); }} onTargets={() => setView('targets')} />}
      {view === 'build' && <BuildPlanScreen entries={s.health} today={s.today} lib={s.lib} saveRoutine={app.workout.saveRoutine}
        onUsed={(p) => { savePlan(store, p); setPlan(p); change(); }} onBack={() => setView('plan')} onHealth={() => setView('health')} />}
      {view === 'cover' && (
        <HomePage {...s} goal="" onWorkout={() => goTo(1)} onToday={() => setView('today')} onReview={() => setView('review')}
          onHealth={() => setView('health')} onProgress={() => setView('progress')} onSettings={() => setView('settings')} syncPill={sync.pill()}
          onPlan={() => setView('plan')}
          plan={plan ? { title: homeLine(plan, s.routines.map((r) => r.id)) } : s.routines.length ? { title: s.routines.map((r) => r.name).join(' · ') } : undefined}
          logBox={<LogBox table={s.table} error={s.storageError} frequent={frequentMeals(s.days, s.today)} onLog={(m) => { const saved = app.logMeal(m); refreshAll(); if (saved !== false) sync.schedule(); return saved; }}
            onAddFood={(k) => { setPrefill(k); setView('foods'); }} />} />
      )}
    </>
  );
}

render(<TwoPages home={<Home />} workout={<Workout />} onReady={(g) => (goTo = g)} />, document.getElementById('app')!);
