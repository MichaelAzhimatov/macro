// 6.12 settings-data — Restore from a backup: pick the file, see what would come in, optional backup, then merge (never wipes)
import { useState } from 'preact/hooks';
import type { App } from '../6.5-app-state/index';
import { Button, Card, FilePicker, Flag, Heading, Label } from '../6.0-design/index';
import { downloadText } from './download';
import { applyRestore, planRestore, readBackup, type RestorePlan } from './restore';

export function RestoreSection({ app, today, onChange }: { app: App; today: string; onChange: () => void }) {
  const [plan, setPlan] = useState<RestorePlan | null>(null);
  const [file, setFile] = useState<Record<string, unknown> | null>(null);   // the checked backup, so the plan can be redone
  const [msg, setMsg] = useState('');
  const read = (text: string) => {
    setMsg('');
    const r = readBackup(text);
    if ('error' in r) { setPlan(null); setFile(null); setMsg(r.error); return; }
    setFile(r.backup); setPlan(planRestore(JSON.parse(app.exportAll()), r.backup, { deleted: app.deletedIds }));
  };
  return (
    <Card>
      <Heading>Restore from a backup</Heading>
      <FilePicker label="Choose the backup .json" accept=".json,application/json" onText={read} />
      {msg && <Flag>{msg}</Flag>}
      {plan && (
        <>
          {plan.lines.map((l) => <div key={l}><Label>{l}</Label></div>)}
          <div><Label>New here: {plan.news.join(' · ')}</Label></div>
          {plan.kept.map((k) => <div key={k}><Label>{k}</Label></div>)}
          {plan.notRestored.map((n) => <Flag key={n}>{n.startsWith('not restored') ? n : `Not restored: ${n}`}</Flag>)}
          {plan.targetsDiffer && file && <Button ghost onTap={() => setPlan(planRestore(JSON.parse(app.exportAll()), file, { backupTargets: true, deleted: app.deletedIds }))}>Use the backup's targets</Button>}
          {[...plan.conflicts, ...plan.warnings].map((c) => <Flag key={c}>{c}</Flag>)}
          <Button ghost onTap={() => downloadText(`macro-backup-${today}.json`, app.exportAll())}>Download a backup first</Button>
          <Button onTap={() => { setMsg(applyRestore(app, plan)); setPlan(null); setFile(null); onChange(); }}>Restore — merges into this phone</Button>
          <Button ghost onTap={() => setPlan(null)}>Cancel</Button>
        </>
      )}
    </Card>
  );
}
