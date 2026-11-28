// 6.12 settings-data — pick a file on the phone and hand its text on (never uploaded anywhere)
import { Label } from '../6.0-design/index';

export const FilePicker = ({ label, accept, onText }: { label: string; accept: string; onText: (text: string) => void }) => (
  <label>
    <Label>{label}</Label>
    <input class="input" type="file" accept={accept}
      onChange={async (e) => { const f = e.currentTarget.files?.[0]; if (f) onText(await f.text()); e.currentTarget.value = ''; }} />
  </label>
);

/** Save text as a file through a temporary link (a download on the phone). */
export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
