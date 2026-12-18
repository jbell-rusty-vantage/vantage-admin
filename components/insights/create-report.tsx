"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { registryRequestJson } from "@/lib/api/registryRequest";
import { fetchAdminUsers, usersQueryKey } from "../operations-registry/users/users-api";
import type { WindowData } from "./window";

export function CreateReport({ data, date }: { data: WindowData; date: string }) {
  const [open, show] = useState(false);
  const create = useMutation({
    mutationFn: () =>
      registryRequestJson<{ report_id: string }>("api/v1/admin/insights/reports", {
        method: "POST",
        body: JSON.stringify({ unit: data.unit, date: date || undefined, observed: data.observed, revision: data.revision }),
      }),
    onSuccess: () => show(true),
  });
  return (
    <>
      <button
        className="crm-button crm-button--primary"
        disabled={create.isPending}
        onClick={() => (create.data ? show(true) : create.mutate())}
      >
        {create.isPending ? "Freezing totals…" : create.data ? "Open report" : "Create report"}
      </button>
      {create.isError && <small role="alert">Couldn’t freeze this report. Refresh the period and review the totals.</small>}
      {open && create.data && <ReportPreview id={create.data.report_id} close={() => show(false)} />}
    </>
  );
}

function ReportPreview({ id, close }: { id: string; close: () => void }) {
  const path = "/api/insights/reports/" + id;
  const users = useQuery({ queryKey: usersQueryKey, queryFn: fetchAdminUsers, staleTime: 0, retry: false });
  const [recipient, select] = useState("");
  const send = useMutation({
    mutationFn: async () => {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient }),
      });
      if (!res.ok)
        throw Error(
          res.status === 403
            ? "Recipient is no longer eligible."
            : res.status === 410
              ? "Email window expired."
              : res.status === 503
                ? "Email is not configured."
                : "Delivery unconfirmed. Retry this same report.",
        );
    },
    retry: false,
  });
  return (
    <dialog
      className="crm-card ws-panel ws-review ws-report"
      aria-label="Report preview"
      onCancel={close}
      ref={(node) => {
        if (node && !node.open) node.showModal();
      }}
    >
      <div className="ws-tools">
        <h2>Performance report · 2 pages</h2>
        <button className="crm-button" onClick={close}>
          Close
        </button>
      </div>
      <iframe title="Two-page performance report" src={path} />
      <div className="ws-tools">
        <a className="crm-link" target="_blank" rel="noreferrer" href={path}>
          View PDF
        </a>
        <a className="crm-link" href={path + "?download=1"} download>
          Download PDF
        </a>
        <select
          aria-label="Report recipient"
          value={recipient}
          disabled={send.isPending}
          onChange={(e) => {
            send.reset();
            select(e.target.value);
          }}
        >
          <option value="">Choose recipient</option>
          {users.data
            ?.filter((u) => u.active && (u.role === "owner" || u.role === "manager"))
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.email} · {u.role}
              </option>
            ))}
        </select>
        <button
          className="crm-button crm-button--primary"
          disabled={!recipient || send.isPending || send.isSuccess || users.isError}
          onClick={() => send.mutate()}
        >
          {send.isPending ? "Sending…" : send.isError ? "Retry email" : "Email report"}
        </button>
      </div>
      {users.isError && <p role="alert">Recipient list unavailable.</p>}
      {send.isSuccess && <p role="status">Accepted for delivery.</p>}
      {send.isError && <p role="alert">{send.error.message}</p>}
      <small>These numbers are frozen. Email is available for 23 hours after the snapshot.</small>
    </dialog>
  );
}
