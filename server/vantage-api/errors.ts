export type VantageApiErrorOptions = {
  status: number;
  message: string;
  backendError?: string;
  issues?: unknown;
  requestId?: string;
  registryCode?: string;
  remediation?: unknown;
  responseType?: string;
  path?: string;
  /** A repeat `POST cancelled-leads` names the booking's existing cancellation (server 409 body). */
  existingCancellationId?: string;
  /** The booking that 409 is about, so Admin can check it is the booking it submitted. */
  bookedLeadId?: string;
  /** A refused new booking (server `NewBookingRefusedError`): why, and the booking that holds the lead or job. */
  conflictReason?: string;
  existingBookingId?: string;
};

export class VantageApiError extends Error {
  readonly status: number;
  readonly backendError?: string;
  readonly issues?: unknown;
  readonly requestId?: string;
  readonly registryCode?: string;
  readonly remediation?: unknown;
  readonly responseType?: string;
  readonly path?: string;
  readonly existingCancellationId?: string;
  readonly bookedLeadId?: string;
  readonly conflictReason?: string;
  readonly existingBookingId?: string;

  constructor(options: VantageApiErrorOptions) {
    super(options.message);
    this.name = "VantageApiError";
    this.status = options.status;
    this.backendError = options.backendError;
    this.issues = options.issues;
    this.requestId = options.requestId;
    this.registryCode = options.registryCode;
    this.remediation = options.remediation;
    this.responseType = options.responseType;
    this.path = options.path;
    this.existingCancellationId = options.existingCancellationId;
    this.bookedLeadId = options.bookedLeadId;
    this.conflictReason = options.conflictReason;
    this.existingBookingId = options.existingBookingId;
  }
}

export class VantageApiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VantageApiConfigurationError";
  }
}
