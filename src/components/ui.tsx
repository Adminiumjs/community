/** The small parts both sides are drawn from. Their classes are in `styles/look.css`. */
import { useId, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";

import { Mono } from "../i18n/index.tsx";
import { FLIPPED, ICONS, type IconName } from "./icons.ts";

export { Mono };
export type { IconName };
export type Tone = "pos" | "warn" | "danger" | "info";

const classes = (...list: (string | false | undefined)[]) => list.filter((c): c is string => typeof c === "string" && c !== "").join(" ");

export function Icon({ name, size = 20, className, style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  const Glyph = ICONS[name];
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={className} style={{ flexShrink: 0, display: "block", ...style }} {...(FLIPPED.has(name) ? { "data-flip": "" } : {})} />;
}

/** `ink` and `line` are for the yellow panel. */
type BtnKind = "plain" | "primary" | "danger" | "quiet" | "ink" | "line";
const KIND: Record<BtnKind, string> = { plain: "", primary: "btn-p", danger: "btn-d", quiet: "btn-q", ink: "btn-i", line: "btn-o" };
export interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: BtnKind;
  large?: boolean;
  wide?: boolean;
  icon?: IconName;
  /** The press is on its way: a second one does nothing. */
  busy?: boolean;
}
export function Btn({ kind = "plain", large = false, wide = false, icon, busy = false, className, children, type = "button", disabled, ...rest }: BtnProps) {
  return (
    <button type={type} className={classes("btn", KIND[kind], large && "btn-l", wide && "btn-wide", className)} disabled={disabled === true || busy} {...(busy ? { "aria-busy": true } : {})} {...rest}>
      {busy ? <Icon name="loader-circle" size={18} className="spin" /> : icon !== undefined ? <Icon name={icon} size={18} /> : null}
      {children !== undefined ? <span>{children}</span> : null}
    </button>
  );
}
export function IconBtn({ icon, label, count = 0, className, ...rest }: { icon: IconName; label: string; /** Shown on the corner; say it in the label too. */ count?: number } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={classes("btn btn-icon btn-q", className)} aria-label={label} {...rest}>
      <Icon name={icon} size={21} />
      {count > 0 ? <span className="count num" aria-hidden="true">{count}</span> : null}
    </button>
  );
}
/** A link inside the app: a real address, opened without leaving the page. */
export function Go({ href, onGo, children, ...rest }: { href: string; onGo: () => void } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        onGo();
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
export const Back = ({ href, onGo, children }: { href: string; onGo: () => void; children: ReactNode }) => (
  <Go href={href} onGo={onGo} className="plain row mu b start" style={{ gap: 6, minHeight: 44, marginBottom: -10 }}>
    <Icon name="arrow-left" size={19} />
    <span>{children}</span>
  </Go>
);

/** A word on a line: "Team", a state. `draft`: a text no lawyer has read yet. */
export const Tag = ({ tone, draft = false, children }: { tone?: Tone; draft?: boolean; children: ReactNode }) => <span className={classes("tag", tone, draft && "draft")}>{children}</span>;

export const initialsOf = (name: string): string => name.split(/\s+/).filter((w) => w !== "").map((w) => w[0]!).slice(0, 2).join("").toUpperCase();
/** Somebody's picture, or their initials; nobody's name: somebody who left. */
export const Avatar = ({ name, picture = null, size = 44 }: { name: string | null; picture?: string | null; size?: number }) => (
  <span className="av" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.38)) }}>
    {picture !== null ? <img src={picture} alt="" /> : name === null ? <Icon name="user-round" size={Math.round(size * 0.5)} /> : size < 32 ? initialsOf(name).slice(0, 1) : initialsOf(name)}
  </span>
);

interface FieldProps {
  label: ReactNode;
  /** Beside the label: "optional". */
  aside?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}
/** A label, its control, and the hint or the problem under it, tied together for a reader. */
export function Field({ label, aside, hint, error, children }: FieldProps) {
  const id = useId();
  const wrong = error !== undefined && error !== null;
  const said = wrong ? error : (hint ?? null);
  return (
    <div className="fld">
      <label className="b" htmlFor={id}>
        {label}
        {aside !== undefined ? <span className="mu" style={{ fontWeight: 400 }}> {aside}</span> : null}
      </label>
      {children({ id, ...(said === null ? {} : { "aria-describedby": `${id}-h` }), ...(wrong ? { "aria-invalid": true as const } : {}) })}
      {said === null ? null : (
        <span className={wrong ? "s b danger" : "s mu"} id={`${id}-h`}>
          {said}
        </span>
      )}
    </div>
  );
}
type Told = Omit<FieldProps, "children">;
export const TextField = ({ label, aside, hint, error, className, ...rest }: Told & InputHTMLAttributes<HTMLInputElement>) => (
  <Field {...{ label, aside, hint, error }}>{(p) => <input className={classes("in", className)} {...rest} {...p} />}</Field>
);
export const TextBox = ({ label, aside, hint, error, className, rows = 3, ...rest }: Told & TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <Field {...{ label, aside, hint, error }}>{(p) => <textarea className={classes("in", className)} rows={rows} dir="auto" {...rest} {...p} />}</Field>
);
export const SelectField = ({ label, aside, hint, error, value, onPick, options, disabled }: Told & { value: string; onPick: (value: string) => void; options: readonly { value: string; label: string }[]; disabled?: boolean }) => (
  <Field {...{ label, aside, hint, error }}>
    {(p) => (
      <select className="in" value={value} disabled={disabled} onChange={(e) => onPick(e.target.value)} {...p}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    )}
  </Field>
);
export function Find({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className="find">
      <input type="search" className="in" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
      <Icon name="search" />
    </div>
  );
}

interface PickProps { checked: boolean; label: ReactNode; sub?: ReactNode; boxed?: boolean; disabled?: boolean }
const Picked = ({ label, sub, strong }: { label: ReactNode; sub?: ReactNode; strong: boolean }) => (
  <span className="grow">
    <span className={strong ? "b" : undefined}>{label}</span>
    {sub !== undefined ? <span className="s mu" style={{ display: "block", marginTop: 2 }}>{sub}</span> : null}
  </span>
);
export const Check = ({ checked, onChange, label, sub, boxed = false, disabled }: PickProps & { onChange: (on: boolean) => void }) => (
  <label className={classes("pick", boxed && "boxed")}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span className="mark" aria-hidden="true"><Icon name="check" size={17} /></span>
    <Picked label={label} sub={sub} strong={boxed || sub !== undefined} />
  </label>
);
export const Radio = ({ name, checked, onChange, label, sub, boxed = false, disabled }: PickProps & { name: string; onChange: () => void }) => (
  <label className={classes("pick", boxed && "boxed")}>
    <input type="radio" name={name} checked={checked} disabled={disabled} onChange={onChange} />
    <span className="mark round" aria-hidden="true" />
    <Picked label={label} sub={sub} strong={boxed || sub !== undefined} />
  </label>
);
export const Switch = ({ checked, onChange, label, sub, disabled }: Omit<PickProps, "boxed"> & { onChange: (on: boolean) => void }) => (
  <label className="switch">
    <Picked label={label} sub={sub} strong />
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    <span className="knob" aria-hidden="true" />
  </label>
);
export const Chips = <V extends string>({ label, value, onPick, options }: { label: string; value: V; onPick: (value: V) => void; options: readonly { value: V; label: ReactNode }[] }) => (
  <div className="chips" role="group" aria-label={label}>
    {options.map((o) => (
      <button key={o.value} type="button" className="btn" aria-pressed={o.value === value} onClick={() => onPick(o.value)}>{o.label}</button>
    ))}
  </div>
);

export const Card = ({ children, className, ...rest }: { children: ReactNode; className?: string; "aria-label"?: string }) => (
  <section className={classes("card pad col", className)} {...rest}>
    {children}
  </section>
);
/** The one yellow thing on a page: what to do next. Never two. */
export const YellowPanel = ({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) => (
  <section className="yellow row wrap between">
    <div className="col grow" style={{ gap: 4, minWidth: "min(240px, 100%)" }}>
      <h2 className="h3">{title}</h2>
      {children !== undefined ? <div>{children}</div> : null}
    </div>
    {action}
  </section>
);
/** What is what, in two columns. */
export const Facts = ({ rows }: { rows: readonly (readonly [ReactNode, ReactNode])[] }) => (
  <dl className="facts">
    {rows.map(([name, value], i) => (
      <div key={i}>
        <dt>{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);
export interface TableColumn<R> { head: string; cell: (row: R) => ReactNode; end?: boolean }
export const Table = <R,>({ label, columns, rows, keyOf }: { label: string; columns: readonly TableColumn<R>[]; rows: readonly R[]; keyOf: (row: R) => string }) => (
  <div className="scroll" tabIndex={0} role="region" aria-label={label}>
    <table className="table">
      <thead>
        <tr>{columns.map((c) => <th key={c.head} scope="col" className={c.end === true ? "end" : undefined}>{c.head}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={keyOf(r)}>{columns.map((c) => <td key={c.head} className={c.end === true ? "end num" : undefined}>{c.cell(r)}</td>)}</tr>
        ))}
      </tbody>
    </table>
  </div>
);
