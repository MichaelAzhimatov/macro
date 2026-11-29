// 6.4 workout-page — the summary card after Finish, with "Copy text" (the text stays selectable if the clipboard is refused)
import { useState } from 'preact/hooks';
import { Button, Card, Heading, Note } from '../6.0-design/index';

export function SummaryCard({ text, onClose }: { text: string; onClose: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null);
  const copy = () => navigator.clipboard?.writeText(text).then(() => setCopied('yes'), () => setCopied('no')) ?? setCopied('no');
  const [title, ...lines] = text.split('\n');
  return (
    <main>
      <Card>
        <Heading>{title}</Heading>
        {lines.map((l) => <Note key={l}>{l}</Note>)}
      </Card>
      <Button onTap={copy}>{copied === 'yes' ? 'Copied' : 'Copy text'}</Button>
      {copied === 'no' && <Note>Couldn't copy — select the text above instead.</Note>}
      <Button ghost onTap={onClose}>Done</Button>
    </main>
  );
}
