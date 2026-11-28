// 6.0 design — the shared parts every screen is built from
import type { ComponentChildren } from 'preact';

type Kids = { children?: ComponentChildren };

export const Card = ({ children, onTap }: Kids & { onTap?: () => void }) => (
  <section class="card" onClick={onTap} role={onTap ? 'button' : undefined}>{children}</section>
);

export const Button = ({ children, onTap, ghost }: Kids & { onTap: () => void; ghost?: boolean }) => (
  <button class={ghost ? 'btn ghost' : 'btn'} onClick={onTap}>{children}</button>
);

export const Heading = ({ children }: Kids) => <h2 class="h">{children}</h2>;

export const Label = ({ children }: Kids) => <span class="label">{children}</span>;

/** A compact grid of Stats (3 per row), e.g. the six daily numbers. */
export const StatGrid = ({ children }: Kids) => <div class="stats">{children}</div>;

/** One list row: main text plus a small numeric meta line (e.g. a meal and its macros). */
export const Row = ({ text, meta }: { text: string; meta: string }) => (
  <div><div class="row-text">{text}</div>{meta ? <div class="row-meta">{meta}</div> : null}</div>
);

/** A big number with a caption, e.g. "1,240 · cal left". `over` colours it as over target. */
export const Stat = ({ value, caption, over }: { value: string; caption: string; over?: boolean }) => (
  <div class={over ? 'stat over' : 'stat'}>
    <b>{value}</b>
    <Label>{caption}</Label>
  </div>
);

/** Where a number came from. Reference values are styled as the least trusted. */
export const SourcePill = ({ source }: { source: 'label' | 'measured' | 'usda' | 'reference' }) => (
  <span class={source === 'reference' ? 'pill reference' : 'pill'}>{source}</span>
);

/** A guardrail warning. Shown only when something is off. */
export const Flag = ({ children }: Kids) => <div class="flag" role="status">{children}</div>;

/** One-line input. Return false from onSubmit to keep the text (e.g. so the user can fix it). */
export const TextBox = ({ placeholder, onSubmit }: { placeholder: string; onSubmit: (text: string) => boolean | void }) => (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      const input = e.currentTarget.elements.namedItem('t') as HTMLInputElement;
      const text = input.value.trim();
      if (text && onSubmit(text) !== false) input.value = '';
    }}
  >
    <input class="input" name="t" placeholder={placeholder} autocomplete="off" enterkeyhint="done" />
  </form>
);

/** A labelled, controlled text input for forms. */
export const Field = ({ label, value, onInput, hint, inputMode }: {
  label: string; value: string; onInput: (v: string) => void; hint?: string; inputMode?: 'text' | 'decimal' | 'numeric';
}) => (
  <label>
    <Label>{label}</Label>
    <input class="input" value={value} placeholder={hint} inputMode={inputMode} autocomplete="off"
      onInput={(e) => onInput(e.currentTarget.value)} />
  </label>
);

/** A row of options, one selected. */
export const Choice = ({ options, value, onPick }: { options: string[]; value: string; onPick: (v: string) => void }) => (
  <div class="choices" role="group">
    {options.map((o) => (
      <button key={o} class={o === value ? 'btn' : 'btn ghost'} aria-pressed={o === value} onClick={() => onPick(o)}>{o}</button>
    ))}
  </div>
);

/** A button that opens the file chooser; hands back the picked file's text. */
export const FilePicker = ({ label, accept, onText }: { label: string; accept: string; onText: (text: string, name: string) => void }) => (
  <label class="btn ghost">
    {label}
    <input type="file" accept={accept} class="visually-hidden"
      onChange={async (e) => {
        const f = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (f) onText(await f.text(), f.name);
      }} />
  </label>
);
