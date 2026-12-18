import type { SalesOutreachCadenceSummaryDto, SalesOutreachConfigurationValue } from "@/lib/api/salesOutreach";
import { cadenceSummaryLines } from "../lib/format";
import { DeskIcon } from "../desk-icons";

type Cadence = SalesOutreachConfigurationValue["cadence"];

function frequency(workflow: string, schedule: string[]) {
  switch (workflow) {
    case "new": return <>New · {schedule.length ? schedule.join(" · ") : "Schedule unavailable"}</>;
    case "daily": return "One call each working day";
    case "quoted": return "Quoted · One call each working day from the first required date";
    case "discretion": return "At the rep’s discretion · No routine calls";
    case "closed": return "Closed · Routine outreach stops";
    case "none": return "No routine schedule";
    default: return "Schedule unavailable";
  }
}

export function DeskRules({ cadence, summary }: { cadence?: Cadence; summary: SalesOutreachCadenceSummaryDto | null }) {
  // Only the Owner receives cadence. The Manager may see exactly the schedule in capabilities.
  const schedule = cadenceSummaryLines(cadence ? {
    policy_version: cadence.policy_version,
    new: {
      days_1_3_calls: cadence.new_days_1_3_calls,
      call_slots: cadence.new_call_slots?.map(({ from_day, to_day, deadline_minutes }) => ({ from_day, to_day, calls_per_day: deadline_minutes.length })) ?? null,
      sms_sequence: cadence.sms_sequence,
    },
    quoted: null,
  } : summary);
  const map = cadence?.priority_map;
  return <section className="od-card od-rules" aria-labelledby="od-rules">
    <h2 className="od-card__title" id="od-rules"><DeskIcon name="info" />How the Desk decides</h2>
    <details><summary>{cadence ? "Contact frequency by priority" : "New lead schedule"}</summary>
      {map ? <>
        {map.codes.map(({ code, workflow }) => <p key={code}><b>Priority {code}</b> · {frequency(workflow, schedule)}</p>)}
        <p>Other priorities · {frequency(map.unmapped_workflow, schedule)}</p>
      </> : schedule.length ? schedule.map((line) => <p key={line}>{line}</p>) : <p>Schedule unavailable</p>}
    </details>
    <details><summary>What changes with priority?</summary>
      <p>Unmet calls and catch-up from the old priority end without a new miss. Calls already credited today in New York count toward the new quota.</p>
    </details>
    <details><summary>What happens during a callback?</summary>
      {cadence && <p>{cadence.callback_mode === "explicit_human_appointment" && cadence.callback_window_minutes !== null
        ? `The window opens at the appointment and lasts ${cadence.callback_window_minutes} minutes. Earlier calls do not complete it.`
        : "Callback window unavailable."}</p>}
      <p>Scheduling pauses routine calls through the appointment date. Texts continue. Calls resume the next working day. Cancelling or replacing before the appointment ends that pause.</p>
      <p>A confirmed qualifying call completes the callback. A verified missed callback stays owed until completed, cancelled or replaced.</p>
    </details>
    <details><summary>Who gets shared pool credit?</summary>
      <p>One verified call completes the shared duty. The caller earns outbound credit and the assignment stays the same.</p>
    </details>
  </section>;
}
