"use client";
/**
 * Small desk primitives styled only by the route-scoped desk token set (`styles/outreach-desk.css`). Color is always
 * paired with text or an icon; progress bars cap at 100% and expose their value to assistive technology.
 */
import { RepPortrait } from "@/components/ui/crm/rep-portrait";
import { useId, useEffect, useRef, useState, type ReactNode } from "react";
import { DeskIcon, type Glyph } from "./desk-icons";
import { ChevronDown, CircleAlert, RefreshCw, type LucideIcon } from "lucide-react";
import type { SalesOutreachFreshness } from "@/lib/api/salesOutreach";
import { absoluteTime, fillPercent, freshnessChips, smsPendingText, readFailureText } from "./lib/format";
import { deskCopy } from "./outreach-desk-copy";
import { useDeskLiveStatus } from "./data/use-desk-live";
import { useChangeFlash } from "./live-motion";

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

export function IconBadge({ icon: Icon, tone = "blue", size }: { icon: LucideIcon; tone?: "blue" | "green" | "red" | "amber" | "gray"; size?: number }) {
  return (
    <span className={cx("od-badge", tone !== "blue" && `od-badge--${tone}`)} style={size ? { width: size, height: size } : undefined} aria-hidden="true">
      <Icon />
    </span>
  );
}

/** A broad pill progress track. `progress` null renders the pending pattern (unknown, never zero). */
export function Track({
  progress,
  done = false,
  size = "md",
  label,
}: {
  progress: number | null;
  done?: boolean;
  size?: "md" | "lg";
  label: string;
}) {
  const pct = fillPercent(progress);
  return (
    <div
      className={cx("od-track", size === "lg" && "od-track--lg", progress === null && "od-track--pending")}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={progress === null ? undefined : Math.round(pct)}
      aria-valuetext={progress === null ? deskCopy.text.pending : `${Math.round(pct)}%`}
    >
      {progress === null ? null : <span className={cx("od-track__fill", done && "od-track__fill--done")} style={{ width: `${pct}%` }} />}
    </div>
  );
}

export function Pill({ variant, children }: { variant: "new" | "quoted" | "neutral" | "amber" | "green" | "red"; children: ReactNode }) {
  return <span className={`od-pill od-pill--${variant}`}>{children}</span>;
}

/** A rep portrait with initials fallback (the sidebar identity's look) for a person's name. */
export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "sm" }) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length >= 2 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}` : (parts[0] ?? "?").slice(0, 2);
  return (
    <span className={cx("od-avatar", size === "sm" && "od-avatar--sm")} aria-hidden="true">
      <RepPortrait name={name} fallback={letters.toUpperCase()} />
    </span>
  );
}

/** Copy job # — the desk's main action. Disabled (never fabricated) while the Job Number is pending. */
export function CopyJobButton({ jobNo, block = false, phone = false }: { jobNo: string | null; block?: boolean; phone?: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!jobNo) return;
    try {
      await navigator.clipboard.writeText(jobNo);
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 1600);
  };
  const c = deskCopy.lead;
  const text = state === "copied" ? c.copied : state === "failed" ? c.copyFailed : phone ? "Copy phone" : c.copy;
  return (
    <button
      type="button"
      data-copy={phone ? "phone" : "job"}
      data-result={state}
      className={cx("od-button", "od-copy", block && "od-button--block")}
      onClick={copy}
      onKeyDown={(event) => event.stopPropagation()}
      disabled={!jobNo}
      aria-label={jobNo ? `${phone ? "Copy phone" : c.copy} ${jobNo}` : c.copyDisabled}
      title={jobNo ? (phone ? "Copy phone" : "Copy job number") : c.jobPending}
    >
      <DeskIcon name={state === "copied" ? "check" : "copy"} size={15} />
      <span aria-live="polite">{text}</span>
    </button>
  );
}

const DOT_CLASS = { green: "od-dot--green", amber: "od-dot--amber", gray: "od-dot--gray" } as const;

/** Header freshness chips: Moving software, RingCentral calls, RingCentral SMS — each its own capture state. */
export function FreshnessChips({ freshness }: { freshness: SalesOutreachFreshness | null | undefined }) {
  const id = useId();
  const live = useDeskLiveStatus();
  if (!freshness) return null;
  const chips = freshnessChips(freshness);
  const alerts = chips.filter((item) => item.tone !== "green").map((item) => item.source + " · " + item.label);
  if (live === "offline") alerts.push("Live updates reconnecting");
  if (smsPendingText(freshness.sms.pending)) alerts.push("Texts pending");
  const times = [freshness.granot.last_observed_at, freshness.calls.last_updated_at, freshness.sms.last_updated_at];
  return <>
    <button className="od-sync" popoverTarget={id} aria-label={deskCopy.freshness.label}>
      <span className={cx("od-dot", alerts.length ? "od-dot--amber" : "od-dot--green")} />
      {alerts.length ? alerts.join(" · ") : "Synced"}
    </button>
    <div className="od-pop" popover="auto" id={id}>
      <h3>Capture status</h3>
      {chips.map((chip, i) => <p className="od-freshness__chip" key={chip.key} data-freshness={chip.key} data-state={chip.tone} title={chip.title}>
        <span className={cx("od-dot", DOT_CLASS[chip.tone])} /> <b>{chip.source}</b> · {chip.label}<br />
        {absoluteTime(times[i] ?? null)}<br />{chip.title}
      </p>)}
    </div>
  </>;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className="od-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" className="od-segmented__item" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A native select dressed as the reference's rounded dropdown (keeps native keyboard and screen reader behavior). */
export function DeskSelect<T extends string>({
  value,
  onChange,
  options,
  label,
  icon: Icon,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  label: string;
  icon?: LucideIcon;
}) {
  return (
    <label className="od-select od-select--native">
      {Icon ? <Icon aria-hidden="true" width={16} height={16} /> : null}
      <span className="od-sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)} aria-label={label}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown aria-hidden="true" width={16} height={16} className="od-select__chevron" />
    </label>
  );
}

/** A search box that submits on Enter and clears on empty. */
export function SearchBox({ value, onSearch, placeholder }: { value: string | null; onSearch: (value: string | null) => void; placeholder: string }) {
  const [draft, setDraft] = useState(value ?? "");
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value ?? "");
  }
  return (
    <form
      className="od-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(draft.trim() || null);
      }}
    >
      <DeskIcon name="search" size={16} />
      <input
        type="search"
        value={draft}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={100}
        onChange={(event) => {
          setDraft(event.target.value);
          if (!event.target.value && value) onSearch(null);
        }}
      />
    </form>
  );
}

export function DeskHeader({ title, subtitle, right }: { title: string; subtitle?: string | null; right?: ReactNode }) {
  return (
    <header className="od-header">
      <div className="od-header__titles">
        <h1 className="od-title">{title}</h1>
        {subtitle ? <p className="od-subtitle">{subtitle}</p> : null}
      </div>
      {right ? <div className="od-header__right">{right}</div> : null}
    </header>
  );
}

export function Notice({ icon, title, children, tone = "gray" }: { icon: LucideIcon; title: string; children?: ReactNode; tone?: "blue" | "green" | "red" | "amber" | "gray" }) {
  return (
    <section className="od-card od-notice" role="status">
      <IconBadge icon={icon} tone={tone} />
      <div>
        <h2>{title}</h2>
        {children ? <div className="od-notice__body">{children}</div> : null}
      </div>
    </section>
  );
}

/**
 * A desk read that failed inside a view. Without data it says what failed and why (in place of skeletons that
 * would never resolve); with older data still shown (`staleAsOf`) it says the view could not refresh.
 */
export function ReadFailure({
  what,
  error,
  onRetry,
  staleAsOf = null,
  inset = false,
  testId,
}: {
  what: string;
  error: unknown;
  onRetry?: () => void;
  staleAsOf?: string | null;
  /** Inside another card (no card frame of its own). */
  inset?: boolean;
  testId?: string;
}) {
  const r = deskCopy.readErrors;
  const retry = onRetry ? (
    <button type="button" className="od-button od-button--quiet" onClick={onRetry}>
      <RefreshCw aria-hidden="true" width={14} height={14} />
      {r.retry}
    </button>
  ) : null;
  if (staleAsOf) {
    return (
      <p className="od-read-error od-read-error--stale" role="status" data-testid={testId}>
        <CircleAlert aria-hidden="true" width={15} height={15} />
        <span>{r.stale(absoluteTime(staleAsOf))}</span>
        {retry}
      </p>
    );
  }
  return (
    <div className={cx(!inset && "od-card", "od-read-error")} role="alert" data-testid={testId}>
      <CircleAlert aria-hidden="true" width={18} height={18} />
      <p>
        <strong>{what}</strong> {readFailureText(error)}
      </p>
      {retry}
    </div>
  );
}

export function SkeletonLine({ width = "100%", height = 12 }: { width?: number | string; height?: number }) {
  return <span className="od-skeleton" style={{ width, height }} aria-hidden="true" />;
}

/** A summary card: a circular icon badge, a title, a big value, an optional pill track and a caption. */
export function SummaryCard({
  icon,
  tone,
  title,
  value,
  progress,
  caption,
  testId,
  flashKey,
}: {
  icon: LucideIcon | Glyph;
  tone: "blue" | "green" | "red" | "amber" | "gray";
  title: string;
  value: ReactNode;
  progress?: { value: number | null; done?: boolean; label: string } | null;
  caption?: ReactNode;
  testId: string;
  /** A live value whose change briefly highlights the card. */
  flashKey?: string | number | null;
}) {
  const flash = useChangeFlash(flashKey);
  return (
    <section className={cx("od-card od-summary", flash && "od-flash")} data-testid={testId}>
      {typeof icon === "string" ? <span className={`od-badge od-badge--${tone}`}><DeskIcon name={icon} size={22} /></span> : <IconBadge icon={icon} tone={tone} />}
      <div className="od-summary__body">
        <h2 className="od-summary__title">{title}</h2>
        <p className={typeof value === "string" && /^D/.test(value) ? "od-summary__value od-summary__value--word" : "od-summary__value"}>{value}</p>
        {progress ? <Track progress={progress.value} done={progress.done} label={progress.label} /> : null}
        {caption ? <p className="od-summary__caption">{caption}</p> : null}
      </div>
    </section>
  );
}
