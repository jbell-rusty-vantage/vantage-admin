import { parseSaveSheetSync, type SaveSheetSync } from "@/lib/api/saveSheetSync";
import { VantageApiError } from "./errors";

export type VantageApiResponse<T = unknown> =
  | {
      kind: "json";
      status: number;
      headers: Headers;
      data: T;
      metadata?: { as_of?: unknown; coverage?: unknown };
      /** The sheet jobs a dashboard write queued (validated `sheet_sync`), forwarded to the browser. */
      sheetSync?: SaveSheetSync;
    }
  | {
      kind: "csv";
      status: number;
      headers: Headers;
      body: ArrayBuffer;
    }
  | {
      kind: "text";
      status: number;
      headers: Headers;
      text: string;
    }
  | {
      kind: "empty";
      status: number;
      headers: Headers;
    };

type BackendEnvelope<T> =
  | { ok: true; data: T; sheet_sync?: unknown }
  | {
      ok: false;
      error?: string;
      issues?: unknown;
      code?: string;
      registry_code?: string;
      remediation?: unknown;
      request_id?: string;
      existing_cancellation_id?: unknown;
      booked_lead_id?: unknown;
      reason?: unknown;
      existing_booking_id?: unknown;
    };

const CONFLICT_REASON = /^[a-z_]{1,40}$/;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Only a well-formed record id is carried forward; anything else is dropped. */
function objectIdOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && OBJECT_ID.test(value) ? value : undefined;
}

function isJsonContentType(contentType: string | null): boolean {
  return contentType?.toLowerCase().includes("application/json") ?? false;
}

function isCsvContentType(contentType: string | null): boolean {
  const normalized = contentType?.toLowerCase() ?? "";
  return normalized.includes("text/csv") || normalized.includes("application/csv");
}

function getRequestId(headers: Headers): string | undefined {
  return (
    headers.get("x-request-id") ??
    headers.get("x-correlation-id") ??
    headers.get("request-id") ??
    undefined
  );
}

export async function parseVantageApiResponse<T = unknown>(
  response: Response,
  path?: string,
): Promise<VantageApiResponse<T>> {
  const contentType = response.headers.get("content-type");
  const requestId = getRequestId(response.headers);

  if (response.status === 204) {
    if (!response.ok) {
      throw new VantageApiError({
        status: response.status,
        message: response.statusText || "Vantage API request failed.",
        requestId,
        responseType: contentType ?? undefined,
        path,
      });
    }

    return {
      kind: "empty",
      status: response.status,
      headers: response.headers,
    };
  }

  if (isCsvContentType(contentType)) {
    const body = await response.arrayBuffer();
    if (!response.ok) {
      throw new VantageApiError({
        status: response.status,
        message: response.statusText || "CSV request failed.",
        requestId,
        responseType: contentType ?? undefined,
        path,
      });
    }

    return {
      kind: "csv",
      status: response.status,
      headers: response.headers,
      body,
    };
  }

  if (isJsonContentType(contentType)) {
    const json = (await response.json()) as BackendEnvelope<T> | T;

    if (
      typeof json === "object" &&
      json !== null &&
      "protection" in json &&
      !("ok" in json)
    ) {
      throw new VantageApiError({
        status: response.status || 401,
        message:
          "Vantage API preview is Vercel-protected. Set Preview-only VANTAGE_API_PROTECTION_BYPASS to the server project's automation bypass secret.",
        requestId,
        responseType: contentType ?? undefined,
        path,
      });
    }

    if (typeof json === "object" && json !== null && "ok" in json) {
      const envelope = json as BackendEnvelope<T>;
      if (!envelope.ok) {
        throw new VantageApiError({
          status: response.status,
          message: envelope.error ?? response.statusText ?? "Vantage API request failed.",
          backendError: envelope.error,
          issues: envelope.issues,
          requestId: envelope.request_id ?? requestId,
          registryCode: envelope.registry_code ?? envelope.code,
          remediation: envelope.remediation,
          responseType: contentType ?? undefined,
          path,
          existingCancellationId: objectIdOrUndefined(envelope.existing_cancellation_id),
          bookedLeadId: objectIdOrUndefined(envelope.booked_lead_id),
          conflictReason:
            typeof envelope.reason === "string" && CONFLICT_REASON.test(envelope.reason) ? envelope.reason : undefined,
          existingBookingId: objectIdOrUndefined(envelope.existing_booking_id),
        });
      }

      return {
        kind: "json",
        status: response.status,
        headers: response.headers,
        data: envelope.data,
        ...saveSheetSyncField(envelope.sheet_sync),
        ...(path && /^\/?api\/v1\/admin\/sales-intelligence(?:\/|\?|$)/.test(path) ? { metadata: {
          as_of: "as_of" in envelope ? envelope.as_of : undefined,
          coverage: "coverage" in envelope ? envelope.coverage : undefined,
        } } : {}),
      };
    }

    if (!response.ok) {
      throw new VantageApiError({
        status: response.status,
        message: response.statusText || "Vantage API request failed.",
        requestId,
        responseType: contentType ?? undefined,
        path,
      });
    }

    return {
      kind: "json",
      status: response.status,
      headers: response.headers,
      data: json as T,
    };
  }

  const text = await response.text();
  if (!response.ok) {
    throw new VantageApiError({
      status: response.status,
      message: text || response.statusText || "Vantage API request failed.",
      backendError: text || undefined,
      requestId,
      responseType: contentType ?? undefined,
      path,
    });
  }

  return {
    kind: "text",
    status: response.status,
    headers: response.headers,
    text,
  };
}

function saveSheetSyncField(value: unknown): { sheetSync?: SaveSheetSync } {
  const sheetSync = parseSaveSheetSync(value);
  return sheetSync ? { sheetSync } : {};
}
