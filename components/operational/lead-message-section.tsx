"use client";

import { FeedbackMessage } from "@/components/ui/feedback";
import { DetailGrid, DetailItem } from "@/components/record-detail/detail-section";
import { OPERATIONAL_COPY } from "@/components/operational/operational-copy";
import { leadSmsEvidence } from "@/components/leads/lead-card-model";
import { formatDate, formatPlain, getValue } from "@/components/operational/operational-helpers";
import type { AdminRecord } from "@/lib/api/admin";

export function LeadMessageSection({ record }: { record: AdminRecord }) {
  const message = getValue(record, "sms_message");
  // Unknown is never shown as unsent: only a stored false reads "Not sent".
  const sent = leadSmsEvidence(record).label;

  if (!message || typeof message !== "object" || Array.isArray(message)) {
    return (
      <div className="space-y-3">
        <FeedbackMessage>{OPERATIONAL_COPY.leadMessage.empty}</FeedbackMessage>
        <DetailGrid>
          <DetailItem label={OPERATIONAL_COPY.leadMessage.sentLabel} value={sent} />
        </DetailGrid>
      </div>
    );
  }

  const smsMessage = message as AdminRecord;
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium text-navy">{OPERATIONAL_COPY.leadMessage.bodyLabel}</p>
        <pre className="whitespace-pre-wrap rounded-md border bg-muted/40 p-3 text-sm">
          {String(smsMessage.body ?? "") || "-"}
        </pre>
      </div>
      <DetailGrid>
        <DetailItem label={OPERATIONAL_COPY.leadMessage.sentLabel} value={sent} />
        <DetailItem label="Status" value={formatPlain(smsMessage.status)} />
        <DetailItem label="Provider status" value={formatPlain(smsMessage.provider_status)} />
        <DetailItem label="To" value={formatPlain(smsMessage.to)} />
        <DetailItem label="From" value={formatPlain(smsMessage.from)} />
        <DetailItem label="Purpose" value={formatPlain(smsMessage.purpose)} />
        <DetailItem label="Twilio message SID" value={formatPlain(smsMessage.twilio_message_sid)} />
        <DetailItem label="Accepted" value={formatDate(smsMessage.accepted_at)} />
        <DetailItem label="Sent" value={formatDate(smsMessage.sent_at)} />
        <DetailItem label="Delivered" value={formatDate(smsMessage.delivered_at)} />
      </DetailGrid>
    </div>
  );
}
