// 6.12 settings-data — Settings: bring your history in, settle exercise names, take everything out
import type { App, Snapshot } from '../6.5-app-state/index';
import { Button, Card, Heading, Label } from '../6.0-design/index';
import { downloadText } from './download';
import { ImportFoods } from './import-foods';
import { ImportLog } from './import-log';
import { RestoreSection } from './restore-section';
import { NamesSection } from './names-screen';
import { SyncSection, type SyncWiring } from '../6.14-sync-settings/index';
import { exportFileName } from './preview';
import { EraseSection } from './erase-section';
import type { Backend } from '../../0-core/0.2-storage-sync/index';

interface Props { snapshot: Snapshot; app: App; onChange: () => void; onTargets: () => void; onBack: () => void; sync?: SyncWiring; backend?: Backend }

export function SettingsScreen({ snapshot: s, app, onChange, onTargets, onBack, sync, backend }: Props) {
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Settings</Heading>
      {sync && <SyncSection {...sync} app={app} download={downloadText} fileName={exportFileName(s.today)} />}
      <ImportLog snapshot={s} app={app} onChange={onChange} />
      <ImportFoods app={app} onChange={onChange} />
      <RestoreSection app={app} today={s.today} onChange={onChange} />
      <NamesSection snapshot={s} app={app} onChange={onChange} />
      <Card>
        <Heading>Your data</Heading>
        <div><Label>Everything stays on this phone. Export saves one file you keep.</Label></div>
        <Button onTap={() => downloadText(exportFileName(s.today), app.exportAll())}>Export all data</Button>
        <Button ghost onTap={onTargets}>Targets</Button>
      </Card>
      {backend && <EraseSection backend={backend} backup={() => downloadText(exportFileName(s.today), app.exportAll())} />}
    </main>
  );
}
