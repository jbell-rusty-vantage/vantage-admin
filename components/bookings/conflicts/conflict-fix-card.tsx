"use client";
/**
 * The reviewed fix on a booking's page (`/bookings/<id>?conflict=<id>`): now, change to, Save. It sends the same
 * update the Edit tab sends (`PATCH booked-leads/:id`), with only the changed fields and, for a new binder or agent,
 * the matching agent shares. Right before saving it reads the conflict and the booking again and stops if either moved.
 */
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, CircleAlert } from "lucide-react";
import { invalidateOperationalMutations } from "@/components/operational/operational-helpers";
import { SaveSheetReceipt } from "@/components/records/sheet-write-receipt";
import { CrmSelect, Notice, ReadFailure } from "@/components/ui/crm";
import { fetchAdminDetail, getRecordId, updateProductionRecord, type AdminRecord } from "@/lib/api/admin";
import { fetchBookingConflicts, type BookingConflict } from "@/lib/api/bookingConflicts";
import { useCatalogOptions } from "@/lib/api/use-catalog-options";
import { queryKeys } from "@/lib/query/keys";
import { FIX_COPY as COPY } from "./conflicts-copy";
import { bookingMatchesConflict, conflictSentence, fixReview, matchAgent, type AgentChoice, type FixReview } from "./conflicts-model";

export function ConflictFixReview({ conflict, review, choice, agents, matches, pending, error, onChoose, onSave }: {
  conflict: BookingConflict;
  review: FixReview;
  /** Set only when the fix is about agents. */
  choice: AgentChoice | null;
  agents: Array<{ value: string; label: string }>;
  matches: boolean;
  pending: boolean;
  error: string | null;
  onChoose: (choice: AgentChoice) => void;
  onSave: () => void;
}) {
  const blocked = matches ? review.blocked : COPY.changed;
  return (
    <section className="rp-box rp-box--wide cf-fix" data-testid="conflict-fix-card" aria-label={COPY.title}>
      <h2>{COPY.title}</h2>
      <p>{conflictSentence(conflict)}</p>
      {choice ? (
        <div className="bf-fields">
          <CrmSelect label={COPY.agent} value={choice.primary} options={[{ value: "", label: COPY.chooseAgent }, ...agents]} onChange={(primary) => onChoose({ ...choice, primary })} />
          <CrmSelect label={COPY.secondAgent} value={choice.second} options={[{ value: "", label: COPY.noSecond }, ...agents.filter((a) => a.value !== choice.primary)]} onChange={(second) => onChoose({ ...choice, second })} />
        </div>
      ) : null}
      <dl className="bf-review">
        {review.rows.map((row) => (
          <div className="bf-review__row" key={row.label}>
            <dt>{row.label}</dt>
            <dd>
              <span className="cf-now"><span className="sr-only">{COPY.now} </span>{row.now}</span>
              <span aria-hidden="true"> → </span>
              <span><span className="sr-only">{COPY.next} </span>{row.next}</span>
            </dd>
          </div>
        ))}
      </dl>
      {review.note && !blocked ? <p className="bf-note">{review.note}</p> : null}
      {blocked ? <p className="bf-note bf-note--amber" data-testid="conflict-fix-blocked">{blocked}</p> : null}
      {error ? <p className="bf-error" role="alert">{COPY.failed} {error}</p> : null}
      <div>
        <button type="button" className="crm-button crm-button--primary" disabled={pending || Boolean(blocked) || !review.patch} onClick={onSave} data-testid="conflict-fix-save">
          {pending ? COPY.saving : COPY.save}
        </button>
      </div>
    </section>
  );
}

export function ConflictFixCard({ conflict, record, onSaved }: { conflict: BookingConflict; record: AdminRecord; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const catalog = useCatalogOptions();
  const roster = { active: catalog.agentOptions.map((option) => option.value), former: catalog.formerAgents };
  const everyone = [...roster.active, ...roster.former];
  const [picked, setPicked] = useState<AgentChoice | null>(null);
  const about = conflict.suggested_fix?.action;
  const names = conflict.sides.owner?.agents ?? [];
  const choice = about === "update_agents" ? picked ?? { primary: matchAgent(names[0], everyone), second: matchAgent(names[1], everyone) } : null;
  const id = getRecordId(record);
  const review = fixReview(conflict, record, roster, choice ?? { primary: "", second: "" });

  const save = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      const [open, latest] = await Promise.all([fetchBookingConflicts("open"), fetchAdminDetail<AdminRecord>("booked-leads", id)]);
      const current = open.items.find((c) => c._id === conflict._id);
      if (current?.fingerprint !== conflict.fingerprint || !bookingMatchesConflict(conflict, latest)) throw new Error(COPY.changed);
      return updateProductionRecord<AdminRecord>("booked-leads", id, patch);
    },
    onSuccess: async () => {
      await invalidateOperationalMutations(queryClient);
      onSaved();
    },
    onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.bookingConflicts.all }),
  });

  if (save.isSuccess) {
    return (
      <div className="rp-box rp-box--wide" data-testid="conflict-fix-saved">
        <Notice icon={Check} tone="green" title={COPY.saved}>{COPY.savedHint}</Notice>
        <SaveSheetReceipt result={save.data} record={{ entityModel: "BookedLead", entityId: id }} />
      </div>
    );
  }
  if (!about || (!review.rows.length && !choice) || catalog.isLoading) return null;
  return (
    <ConflictFixReview
      conflict={conflict}
      review={review}
      choice={choice}
      agents={[
        ...catalog.agentOptions,
        // Only the former agents this sale is about: the sheet's and the booking's own.
        ...roster.former.filter((name) => matchAgent(name, [...names, ...(conflict.sides.vantage?.agents ?? [])])).map((name) => ({ value: name, label: COPY.former(name) })),
      ]}
      matches={bookingMatchesConflict(conflict, record)}
      pending={save.isPending}
      error={save.error instanceof Error ? save.error.message : null}
      onChoose={setPicked}
      onSave={() => review.patch && save.mutate(review.patch)}
    />
  );
}

/** Says so when the link's conflict is gone or could not be read. */
export function ConflictUnavailable({ error }: { error: unknown }) {
  return error ? <ReadFailure what={COPY.loadFailed} error={error} /> : <Notice icon={CircleAlert} tone="amber" title={COPY.gone} testId="conflict-gone" />;
}
