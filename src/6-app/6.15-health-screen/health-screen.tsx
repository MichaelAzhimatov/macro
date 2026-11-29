// 6.15 health-screen — everything health in one place: vitamins and minerals, lab results, injuries, illnesses and protocols
import type { App, Snapshot } from '../6.5-app-state/index';
import { Button, Heading } from '../6.0-design/index';
import { ContextCard } from './context-card';
import { EntriesSection } from './entries-section';
import { healthReport } from './health-view';
import { LabsCard } from './labs-card';
import { VitaminsCard } from './vitamins-card';
import { vitaminView } from './vitamin-view';

interface Props { snapshot: Snapshot; app: App; onChange: () => void; onBack: () => void }

export function HealthScreen({ snapshot: s, app, onChange, onBack }: Props) {
  const report = healthReport(s);
  return (
    <main>
      <Button ghost onTap={onBack}>← Back</Button>
      <Heading>Health</Heading>
      <VitaminsCard view={report.rows ? vitaminView(report.rows) : null} empty={report.empty} />
      <LabsCard labs={s.labs} today={s.today} app={app} onChange={onChange} />
      <EntriesSection entries={s.health} today={s.today} app={app} onChange={onChange} />
      <ContextCard context={s.context} app={app} onChange={onChange} />
    </main>
  );
}
