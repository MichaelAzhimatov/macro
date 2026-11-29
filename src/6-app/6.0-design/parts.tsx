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
export const TextBox = ({ placeholder, onSubmit, initial }: { placeholder: string; onSubmit: (text: string) => boolean | void; initial?: string }) => (
  <form
    onSubmit={(e) => {
      e.preventDefault();
      const input = e.currentTarget.elements.namedItem('t') as HTMLInputElement;
      const text = input.value.trim();
      if (text && onSubmit(text) !== false) input.value = '';
    }}
  >
    <input class="input" name="t" placeholder={placeholder} defaultValue={initial} autocomplete="off" enterkeyhint="done" />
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

/** One macro against its target: name, numbers, and a bar. `state` colours the bar. */
export const Meter = ({ label, text, ratio, state }: { label: string; text: string; ratio: number; state: 'good' | 'high' | 'low' }) => (
  <div class="meter">
    <div class="meter-head"><Label>{label}</Label><span class="num">{text}</span></div>
    <div class="meter-bar"><i class={state} style={{ width: `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%` }} /></div>
  </div>
);

/** Where the calories come from: protein, carbs, fat as one bar with a key. Shares are 0–100. */
export const Split = ({ protein, carb, fat }: { protein: number; carb: number; fat: number }) => (
  <div>
    <div class="split" role="img" aria-label={`Protein ${protein}%, carbs ${carb}%, fat ${fat}%`}>
      <i class="p" style={{ width: `${protein}%` }} /><i class="c" style={{ width: `${carb}%` }} /><i class="f" style={{ width: `${fat}%` }} />
    </div>
    <div class="split-key"><span class="p">Protein {protein}%</span><span class="c">Carbs {carb}%</span><span class="f">Fat {fat}%</span></div>
  </div>
);

/** A group of related pieces with even spacing inside and a gap around it. */
export const Block = ({ children }: Kids) => <div class="block">{children}</div>;

/** Meters laid out two per row. */
export const Meters = ({ children }: Kids) => <div class="meters">{children}</div>;

/** A heading with a small action on the right (e.g. "Home" + Settings). */
export const HeadRow = ({ children }: Kids) => <div class="head-row">{children}</div>;

/** Plain small text for a sentence of detail (not a label: normal case, readable). */
export const Note = ({ children }: Kids) => <p class="note">{children}</p>;

/** A short status word with a tone, e.g. a vitamin verdict. */
export const Badge = ({ text, tone }: { text: string; tone: 'good' | 'low' | 'high' | 'muted' }) => (
  <span class={`badge ${tone}`}>{text}</span>
);

/** The camera view for scanning (muted, inline). Pass a ref to attach the stream. */
export const Viewfinder = ({ videoRef }: { videoRef: { current: HTMLVideoElement | null } }) => (
  <video class="viewfinder" ref={videoRef as never} muted playsInline autoplay aria-label="Camera view for scanning" />
);

/** A compact data table. `numeric` lists column indexes set in the number font, right-aligned; `scroll` lets a wide table slide sideways. */
export const Table = ({ head, rows, foot, numeric = [], scroll }: {
  head: string[]; rows: ComponentChildren[][]; foot?: ComponentChildren[]; numeric?: number[]; scroll?: boolean;
}) => {
  const line = (cells: ComponentChildren[], th?: boolean) => (
    <tr>{cells.map((c, i) => {
      const cls = numeric.includes(i) ? 'num r' : undefined;
      return th ? <th key={i} class={cls}>{c}</th> : <td key={i} class={cls}>{c}</td>;
    })}</tr>
  );
  return (
    <div class={scroll ? 'tbl-wrap scroll' : 'tbl-wrap'}>
      <table class="tbl">
        <thead>{line(head, true)}</thead>
        <tbody>{rows.map((r) => line(r))}</tbody>
        {foot && <tfoot>{line(foot)}</tfoot>}
      </table>
    </div>
  );
};
