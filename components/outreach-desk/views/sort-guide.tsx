import { useId } from "react";
import type { useDeskUrl } from "../data/use-desk-url";
import type { MovePreset } from "../data/desk-url";
import { DeskIcon } from "../desk-icons";
import { deskCopy } from "../outreach-desk-copy";
import { DeskSelect } from "../primitives";

type Url = ReturnType<typeof useDeskUrl>;
const c = deskCopy.my;

export function SortControl({ url }: { url: Url }) {
  const help = useId();
  const sort = url.get("sort") ?? "lead_received";
  const reverse = (url.get("direction") ?? (sort === "lead_received" ? "desc" : "asc")) === "desc";
  return <div className="od-sort">
    <DeskIcon name="sort" />
    <DeskSelect label={c.sortLabel} value={sort} options={Object.entries(c.sorts).map(([value, label]) => ({ value, label }))}
      onChange={(value) => url.update({ sort: value === "lead_received" ? null : value, direction: null })} />
    {(sort === "lead_received" || sort === "last_interaction") &&
      <button className="od-direction" aria-label={reverse ? c.oldest : c.newest} title={reverse ? c.newest : c.oldest}
        onClick={() => url.update({ direction: reverse ? "asc" : "desc" })}>{reverse ? "↓" : "↑"}</button>}
    <button aria-label="Sort help" popoverTarget={help}><DeskIcon name="info" /></button>
    <aside popover="auto" id={help} className="od-pop" aria-label="Sort help">
      <h3>Sort help</h3>
      <p><b>Lead received</b> orders by arrival, newest first by default.</p>
      <p><b>Overdue first</b> puts the earliest outstanding deadlines first.</p>
      <p><b>Last interaction</b> orders by contact time, oldest first by default.</p>
      <p><b>Move date</b> puts the soonest move first and unknown dates last.</p>
      <button className="od-button" popoverTarget={help} popoverTargetAction="hide">Close</button>
    </aside>
  </div>;
}

export function QueueFilters({ url }: { url: Url }) {
  const id = useId();
  const move = url.get("move") as MovePreset | null;
  const active = ["priority", "move", "move_from", "move_to", "move_unknown"].some((key) => url.get(key));
  return <>
    <DeskSelect className="od-work-state" label={c.workLabel} value={url.get("state") ?? "needs_contact"}
      options={Object.entries(c.work).map(([value, label]) => ({ value, label }))}
      onChange={(value) => url.update({ state: value === "needs_contact" ? null : value })} />
    <button className="od-button od-filter" popoverTarget={id}><DeskIcon name="settings" />Filters{active && " •"}</button>
    <form id={id} className="od-pop" popover="auto" key={url.query} onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      const from = String(values.get("from") ?? "");
      const to = String(values.get("to") ?? "");
      const end = form.elements.namedItem("to") as HTMLInputElement;
      end.setCustomValidity(from && to && from > to ? "Choose an end date on or after the start date." : "");
      if (!form.reportValidity()) return;
      form.hidePopover();
      url.update({ priority: String(values.get("priority")), move: String(values.get("move")),
        move_from: from, move_to: to, move_unknown: String(values.get("unknown") ?? "") });
    }}>
      <h3>Filters</h3>
      <label>Priority<input className="od-input" name="priority" placeholder="Code or unknown" pattern="[0-9]{1,3}|unknown" defaultValue={url.get("priority") ?? ""} /></label>
      <label>Move date<select className="od-select" name="move" defaultValue={move ?? ""} onChange={(event) => {
        const form = event.currentTarget.form!;
        for (const name of ["from", "to", "unknown"]) {
          const field = form.elements.namedItem(name) as HTMLInputElement;
          field.value = "";
          field.disabled = Boolean(event.target.value);
          field.setCustomValidity("");
        }
      }}>
        <option value="">Any or custom</option>
        {(["upcoming", "today", "next7", "past", "unknown"] as const).map((value) => <option value={value} key={value}>{c.moveDates[value]}</option>)}
      </select></label>
      {(["from", "to"] as const).map((name) => <label key={name}>{name === "from" ? "From" : "Through"}
        <input className="od-input" disabled={!!move} type="date" name={name} defaultValue={url.get("move_" + name) ?? ""}
          onInput={(e) => (e.currentTarget.form!.elements.namedItem("to") as HTMLInputElement).setCustomValidity("")} /></label>)}
      <label>Unknown dates<select className="od-select" disabled={!!move} name="unknown" defaultValue={url.get("move_unknown") ?? ""}>
        <option value="">Default</option><option value="include">Include</option><option value="exclude">Exclude</option><option value="only">Only unknown</option>
      </select></label>
      <button type="submit" className="od-button">Apply</button>{" "}
      <button type="button" className="od-button od-button--quiet" onClick={(e) => {
        e.currentTarget.form!.hidePopover();
        url.update({ priority: null, move: null, move_from: null, move_to: null, move_unknown: null });
      }}>Reset</button>
    </form>
  </>;
}
