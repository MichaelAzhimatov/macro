// 6.14 sync-settings — the Settings card: server URL and key, Sync now, the status line, and the review of damaged data
import { useEffect, useState } from 'preact/hooks';
import type { Backend, Store } from '../../0-core/0.2-storage-sync';
import { Button, Card, Field, Flag, Heading, Label } from '../6.0-design';
import { cleanUrl, loadConfig, maskKey, saveConfig } from './config';
import type { SyncController } from './controller';
import { keptPreview } from './status';

interface Props {
  sync: SyncController;
  store: Pick<Store, 'damaged' | 'kept'>;
  backend: Backend;   // where the URL and key live: this phone's localStorage
  app: { exportAll: () => string };
  download: (fileName: string, text: string) => void;
  fileName: string;
}

/** What the app wires in; the Settings screen adds its own export and download helpers. */
export type SyncWiring = Pick<Props, 'sync' | 'store' | 'backend'>;

export function SyncSection({ sync, store, backend, app, download, fileName }: Props) {
  const [, redraw] = useState(0);
  useEffect(() => sync.subscribe(() => redraw((n) => n + 1)), [sync]);
  const saved = loadConfig(backend);
  const [url, setUrl] = useState(saved?.url ?? '');
  const [key, setKey] = useState('');   // never filled in from storage: only the last 4 characters are ever shown
  const [error, setError] = useState('');
  const save = () => {
    const u = cleanUrl(url);
    const k = key.trim() || saved?.key || '';
    if ('error' in u) return setError(u.error);
    if (!k) return setError('Enter the sync key.');
    saveConfig(backend, u.url, k);
    setUrl(u.url); setKey(''); setError('');
    sync.schedule();
  };
  const damaged = store.damaged();
  const copies = Object.entries(store.kept(damaged));
  return (
    <Card>
      <Heading>Sync</Heading>
      <div><Label>{sync.status()}</Label></div>
      <Field label="Server URL" value={url} onInput={setUrl} hint="https://…" />
      <label>
        <Label>Key{saved ? ` (saved: ${maskKey(saved.key)})` : ''}</Label>
        <input class="input" type="password" autocomplete="off" value={key} placeholder={saved ? 'leave empty to keep the saved key' : ''}
          onInput={(e) => setKey(e.currentTarget.value)} />
      </label>
      {error && <Flag>{error}</Flag>}
      <Button onTap={save}>Save</Button>
      <Button ghost onTap={() => void sync.syncNow()}>Sync now</Button>
      {damaged.length > 0 && (
        <Card>
          <Heading>Damaged data</Heading>
          <div><Label>Some data on this phone could not be read, so it was kept aside and is not being synced. Nothing was deleted.</Label></div>
          {damaged.map((kind) => <div key={kind}><b>{kind}</b></div>)}
          {copies.map(([name, raw]) => <div key={name}><Label>{name}</Label><div class="num">{keptPreview(raw)}</div></div>)}
          <Button ghost onTap={() => download(fileName, app.exportAll())}>Export kept copies</Button>
          <Button onTap={() => void sync.acknowledge()}>I've seen this — sync again</Button>
        </Card>
      )}
    </Card>
  );
}
