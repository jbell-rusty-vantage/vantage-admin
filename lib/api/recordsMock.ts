/**
 * Leads and Bookings mock (Harbor Blue preview): synthetic Form Leads, Call Leads and Booked Leads so `/leads` and
 * `/bookings` render in the BFF mock mode (`OUTREACH_DESK_MOCK`, never on Vercel production) without a server. Every
 * name, phone, email and job number is fictional. Read only: lists answer the first page with every row (filters
 * other than the Form/Call split are not applied), details answer by id, and writes are refused so nothing pretends
 * to save.
 */
import type { AdminRecord } from "./admin";

const LIST = /^\/?api\/v1\/admin\/(form-leads|call-leads|booked-leads|cancelled-leads)$/;
const DETAIL = /^\/?api\/v1\/admin\/(form-leads|call-leads|booked-leads|cancelled-leads)\/([^/]+)$/;

type Resource = "form-leads" | "call-leads" | "booked-leads" | "cancelled-leads";

const MINUTE = 60_000;
const ago = (now: Date, minutes: number) => new Date(now.getTime() - minutes * MINUTE).toISOString();
const inDays = (now: Date, days: number) => new Date(now.getTime() + days * 1440 * MINUTE).toISOString().slice(0, 10);

const REPS = {
  maya: { id: "agent-maya", name: "Maya Torres" },
  eli: { id: "agent-eli", name: "Eli Brooks" },
  ava: { id: "agent-ava", name: "Ava Lewis" },
} as const;

type LeadSeed = {
  id: string;
  name: string;
  job?: string;
  priority?: number;
  from: [string, string];
  to: [string, string];
  moveInDays?: number;
  size?: string;
  quoted?: number;
  rep?: keyof typeof REPS;
  company: string;
  companyLabel: string;
  sms?: boolean;
  minutesAgo: number;
  booked?: string;
  cancelled?: string;
  bad?: string;
  duplicate?: boolean;
  hidden?: boolean;
  granotDiffers?: boolean;
};

const FORM_SEEDS: LeadSeed[] = [
  { id: "mock-form-1", name: "Alex Parker", job: "5562401", priority: 1, from: ["Miami", "FL"], to: ["Raleigh", "NC"], moveInDays: 12, size: "3 Bedroom", quoted: 4280, rep: "maya", company: "top10_leads", companyLabel: "Top10", sms: true, minutesAgo: 18 },
  { id: "mock-form-2", name: "Jamie Reed", job: "5562398", priority: 3, from: ["Austin", "TX"], to: ["Denver", "CO"], moveInDays: 21, size: "2 Bedroom", rep: "eli", company: "tbm_leads", companyLabel: "TBM", sms: false, minutesAgo: 44 },
  { id: "mock-form-3", name: "Sam Lin", from: ["Tampa", "FL"], to: ["Boston", "MA"], moveInDays: 30, size: "Studio", company: "main_site", companyLabel: "Main site", minutesAgo: 71 },
  { id: "mock-form-4", name: "Taylor Moss", job: "5562377", priority: 2, from: ["Atlanta", "GA"], to: ["Newark", "NJ"], moveInDays: 9, size: "4 Bedroom", quoted: 6120, rep: "ava", company: "get_movers_leads", companyLabel: "GetMovers", sms: true, minutesAgo: 130, booked: "mock-booking-1", granotDiffers: true },
  { id: "mock-form-5", name: "Jordan Lee", job: "5562350", priority: 1, from: ["Orlando", "FL"], to: ["Austin", "TX"], moveInDays: 5, size: "1 Bedroom", quoted: 2760, rep: "maya", company: "top10_leads", companyLabel: "Top10", sms: true, minutesAgo: 380, booked: "mock-booking-2", cancelled: "mock-cancel-1" },
  { id: "mock-form-6", name: "Robin Patel", from: ["Dallas", "TX"], to: ["Phoenix", "AZ"], size: "2 Bedroom", company: "tbm_leads", companyLabel: "TBM", minutesAgo: 520, bad: "disconnected_number" },
  { id: "mock-form-7", name: "Robin Patel", from: ["Dallas", "TX"], to: ["Phoenix", "AZ"], size: "2 Bedroom", company: "tbm_leads", companyLabel: "TBM", minutesAgo: 525, duplicate: true },
];

const CALL_SEEDS: LeadSeed[] = [
  { id: "mock-call-1", name: "Morgan Hunt", job: "5562410", priority: 2, from: ["Charlotte", "NC"], to: ["Nashville", "TN"], moveInDays: 16, quoted: 3540, rep: "eli", company: "top10_leads", companyLabel: "Top10", minutesAgo: 9 },
  { id: "mock-call-2", name: "Casey Miller", job: "5562333", priority: 1, from: ["Seattle", "WA"], to: ["Boise", "ID"], moveInDays: 3, quoted: 2840, rep: "ava", company: "main_site", companyLabel: "Main site", sms: true, minutesAgo: 260, booked: "mock-booking-3" },
  { id: "mock-call-3", name: "Drew Lane", from: ["Chicago", "IL"], to: ["Denver", "CO"], company: "tbm_prime_leads", companyLabel: "TBM Prime", minutesAgo: 610, hidden: true },
];

function leadRecord(seed: LeadSeed, kind: "form" | "call", now: Date, index: number): AdminRecord {
  const rep = seed.rep ? REPS[seed.rep] : null;
  return {
    _id: seed.id,
    name: seed.name,
    phone_number: `555010${String(index).padStart(4, "0")}`,
    email: kind === "form" ? `${seed.name.toLowerCase().replace(/\s+/g, ".")}@example.test` : undefined,
    timestamp: ago(now, seed.minutesAgo),
    job_no: seed.job,
    granot_priority: seed.priority,
    pickup_city: seed.from[0],
    pickup_state: seed.from[1],
    delivery_city: seed.to[0],
    delivery_state: seed.to[1],
    move_date: seed.moveInDays === undefined ? undefined : inDays(now, seed.moveInDays),
    move_size: kind === "form" ? seed.size : undefined,
    local: kind === "call" ? "long_distance" : undefined,
    quoted: seed.quoted,
    receiver_agent: rep?.id,
    receiver_agent_name_snapshot: rep?.name,
    source_company: seed.company,
    source_company_label_snapshot: seed.companyLabel,
    sms_message_sent: seed.sms,
    booked: seed.booked,
    cancelled: seed.cancelled,
    bad_lead: seed.bad,
    duplicate: seed.duplicate === true,
    no_sync: seed.hidden === true,
    granot_contact_snapshot: seed.granotDiffers ? { differs_from_ingested: true } : undefined,
  } as AdminRecord;
}

function bookings(now: Date): AdminRecord[] {
  const booking = (fields: Record<string, unknown>) => fields as AdminRecord;
  return [
    booking({
      _id: "mock-booking-3",
      customer_name: "Casey Miller",
      job_no: "5562333",
      book_date: inDays(now, 0),
      total_binder_amount: 2840,
      deposit_amount: 500,
      merchant: "Stripe",
      agent_allocations: [{ agent_name_snapshot: REPS.ava.name, binder_amount: 2840 }],
      employee_source_snapshot: { source_company_label_snapshot: "Main site" },
      lead_ref: "mock-call-2",
      lead_model: "CallLead",
      case_file_summary: { origin: { city: "Seattle", state: "WA" }, destination: { city: "Boise", state: "ID" }, pickup: inDays(now, 3) },
      sheet_sync: [{ status: "synced", target: "master_booked", tab_name: "Booked Deals" }],
    }),
    booking({
      _id: "mock-booking-1",
      customer_name: "Taylor Moss",
      job_no: "5562377",
      book_date: inDays(now, -1),
      total_binder_amount: 6120,
      deposit_amount: 1000,
      merchant: "Authorize.net",
      agent_allocations: [
        { agent_name_snapshot: REPS.ava.name, binder_amount: 3060 },
        { agent_name_snapshot: REPS.maya.name, binder_amount: 3060 },
      ],
      employee_source_snapshot: { source_company_label_snapshot: "GetMovers" },
      lead_ref: "mock-form-4",
      lead_model: "FormLead",
      auto_match: { rule: "form_job_no_exact" },
      case_file_summary: { origin: { city: "Atlanta", state: "GA" }, destination: { city: "Newark", state: "NJ" }, pickup: inDays(now, 9) },
      sheet_sync: [{ status: "pending", target: "master_booked", tab_name: "Booked Deals" }],
    }),
    booking({
      _id: "mock-booking-4",
      customer_name: "Riley Shaw",
      job_no: "5562290",
      book_date: inDays(now, -2),
      total_binder_amount: 1980,
      deposit_amount: 300,
      merchant: "Stripe",
      agent: REPS.eli.name,
      is_referral_booking: true,
      case_file_summary: { origin: { city: "Tucson", state: "AZ" }, destination: { city: "San Diego", state: "CA" } },
    }),
    booking({
      _id: "mock-booking-2",
      customer_name: "Jordan Lee",
      job_no: "5562350",
      book_date: inDays(now, -3),
      total_binder_amount: 2760,
      deposit_amount: 400,
      merchant: "Stripe",
      agent_allocations: [{ agent_name_snapshot: REPS.maya.name, binder_amount: 2760 }],
      employee_source_snapshot: { source_company_label_snapshot: "Top10" },
      lead_ref: "mock-form-5",
      lead_model: "FormLead",
      cancelled: { _id: "mock-cancel-1", cancel_date: inDays(now, -1), refund_amount: 0, reason: "Customer changed plans" },
      case_file_summary: { origin: { city: "Orlando", state: "FL" }, destination: { city: "Austin", state: "TX" }, pickup: inDays(now, 5) },
      sheet_sync: [{ status: "synced", target: "master_booked", tab_name: "Booked Deals", row_number: 24 }],
    }),
  ];
}

function rows(resource: Resource, now: Date): AdminRecord[] {
  if (resource === "form-leads") return FORM_SEEDS.map((seed, index) => leadRecord(seed, "form", now, index + 1));
  if (resource === "call-leads") return CALL_SEEDS.map((seed, index) => leadRecord(seed, "call", now, index + 40));
  if (resource === "booked-leads") return bookings(now);
  return bookings(now).filter((row) => row.cancelled).map(row=>({
    ...row, ...(row.cancelled as AdminRecord),booked_lead:row,sheet_sync:[],
  }));
}

/** The mock answer for a Leads or Bookings call, or null when the path is not one of these. */
export function mockRecordsResponse(input: { method: string; path: string; now?: Date }): { status: number; body: unknown } | null {
  const now = input.now ?? new Date();
  const list = LIST.exec(input.path);
  const detail = list ? null : DETAIL.exec(input.path);
  if (!list && !detail) return null;
  if (input.method !== "GET") return { status: 405, body: { ok: false, error: "The local preview is read-only." } };
  const resource = (list ?? detail)![1] as Resource;
  const items = rows(resource, now);
  if (list) {
    return { status: 200, body: { ok: true, data: { items, page: 1, limit: items.length, total: items.length, has_next_page: false, next_cursor: null } } };
  }
  const found = items.find((row) => row._id === decodeURIComponent(detail![2]));
  return found ? { status: 200, body: { ok: true, data: found } } : { status: 404, body: { ok: false, error: "Not found." } };
}
