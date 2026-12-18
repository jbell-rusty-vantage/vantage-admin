export const BOOKING_FORM_COPY = {
  pageTitle: "Precise Booking Form",
  pageHint:
    "Book from a selected Form Lead, a Call Lead Job Number, a Referral, or as a Leadless Booking.",
  leadSourceHint:
    "Book from a Form Lead, Call Lead, Referral, or Leadless Booking. A Leadless Booking does not need a stored Lead.",
  callPhoneHint: "Optional. A phone tied to a different lead can prevent automatic matching.",
  successLinked: "Booking saved and linked to the lead.",
  successReferral:
    "Referral booking created. The backend will sync it to the Master Booked Sheet.",
  successPending:
    "Booking saved without a linked lead. An owner can connect it later. Do not submit again.",
  missingFieldsPrefix: "Please enter the required",
  missingFieldsSuffix: "before creating the booking.",
} as const;
