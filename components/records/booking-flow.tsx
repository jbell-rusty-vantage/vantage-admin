/**
 * Shared pieces of the booking workflows (Booking → Cancellation, Lead → Booking): the Details → Review → Receipt
 * progress line, the review list and the note band. Presentational only; styles in app/styles/booking-flow.css.
 */
import type { ReactNode } from "react";
import { cx } from "@/components/ui/crm/primitives";

export type BookingFlowStep = "details" | "review" | "receipt";

const STEPS: Array<{ key: BookingFlowStep; label: string }> = [
  { key: "details", label: "Details" },
  { key: "review", label: "Review" },
  { key: "receipt", label: "Receipt" },
];

export function BookingFlowProgress({ step }: { step: BookingFlowStep }) {
  const current = STEPS.findIndex((entry) => entry.key === step);
  return (
    <ol className="bf-progress" aria-label="Steps" data-testid="booking-flow-progress" data-step={step}>
      {STEPS.map((entry, index) => (
        <li
          key={entry.key}
          className={cx("bf-progress__step", index === current && "bf-progress__step--current", index < current && "bf-progress__step--done")}
          aria-current={index === current ? "step" : undefined}
        >
          <b>{index + 1}</b>
          {entry.label}
        </li>
      ))}
    </ol>
  );
}

export type ReviewRow = { label: string; value: ReactNode };

export function BookingFlowReview({ rows, testId }: { rows: ReviewRow[]; testId?: string }) {
  return (
    <dl className="bf-review" data-testid={testId}>
      {rows.map((row) => (
        <div key={row.label} className="bf-review__row">
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BookingFlowNote({ children, tone = "blue", testId }: { children: ReactNode; tone?: "blue" | "amber"; testId?: string }) {
  return (
    <div className={cx("bf-note", tone === "amber" && "bf-note--amber")} data-testid={testId}>
      {children}
    </div>
  );
}
