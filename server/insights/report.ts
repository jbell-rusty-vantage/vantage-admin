import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { z } from "zod";

const range = z.object({ start: z.iso.date(), end_exclusive: z.iso.date(), cutoff: z.iso.datetime(), partial: z.boolean() });
const n = z.number().finite();
const summary = z.object({
  range,
  coverage: z.enum(["full", "limited"]),
  series: z.array(n).max(31),
  totals: z.object({
    leads: n,
    bookings: n,
    cancellations: n,
    net: n,
    eligible: n,
    converted: n,
    binder: n,
    deposits: n,
    refunds: n.nullable(),
    spend: n,
    unpriced: n,
  }),
  texts: z.object({ sent: n, failed: n, skipped: n, deferred: n }).nullable(),
});
export const reportSchema = z.object({
  version: z.literal(1),
  report_id: z.string().regex(/^[a-f0-9]{64}$/),
  unit: z.enum(["day", "week", "month", "year"]),
  observed: z.iso.datetime(),
  current: summary,
  prior: summary,
  reps: z.array(z.object({ name: z.string().max(50), bookings: n, binder: n })).max(6),
  sources: z.array(z.object({ name: z.string().max(50), leads: n, converted: n, spend: n })).max(6),
  sites: z.array(z.object({ site: z.string().max(80), visits: n.nullable(), forms: n.nullable() })).max(6),
});
export type Report = z.infer<typeof reportSchema>;
const ink = rgb(0.08, 0.18, 0.33),
  blue = rgb(0.14, 0.37, 0.82),
  muted = rgb(0.3, 0.4, 0.52),
  pale = rgb(0.93, 0.96, 1),
  white = rgb(1, 1, 1),
  sky = rgb(0.64, 0.84, 1);
const fmt = (x: number | null | undefined) => (x == null ? "Unavailable" : x.toLocaleString("en-US"));
const usd = (x: number | null) =>
  x === null ? "Unavailable" : x.toLocaleString("en-US", { style: "currency", currency: "USD" });
const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }) + " ET";
const period = (r: Report["current"]["range"]) =>
  r.start + " to " + new Date(Date.parse(r.end_exclusive) - 86400000).toISOString().slice(0, 10);

// No build timestamp, external assets or queries. Preview, download and email use these same bytes.
export async function renderReport(input: Report) {
  const r = reportSchema.parse(input);
  const file = await PDFDocument.create({ updateMetadata: false });
  const regular = await file.embedFont(StandardFonts.Helvetica);
  const bold = await file.embedFont(StandardFonts.HelveticaBold);
  const a = r.current.totals,
    b = r.prior.totals;
  const comparable = r.prior.coverage === "full";
  for (const index of [1, 2]) {
    const page = file.addPage([612, 792]);
    const rect = (x: number, y: number, width: number, height: number, color = pale) =>
      page.drawRectangle({ x, y: 792 - y - height, width, height, color });
    const text = (value: string, x: number, y: number, size = 10, color = ink, strong = false, width = 540, right = false) => {
      const font = strong ? bold : regular;
      const raw = value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^ -~]/g, "-");
      let line = raw;
      while (line.length && font.widthOfTextAtSize(line, size) > width) line = line.slice(0, -1);
      if (line !== raw) line = line.slice(0, -3) + "...";
      page.drawText(line, { x: right ? x - font.widthOfTextAtSize(line, size) : x, y: 792 - y, size, font, color });
    };
    function table(y: number, headers: string[], rows: string[][]) {
      const w = 290 / (headers.length - 1);
      for (const [i, row] of [headers, ...rows].entries()) {
        const top = y + i * 21;
        if (i === 0 || i % 2 === 0) rect(34, top, 544, 21, i === 0 ? pale : rgb(0.965, 0.976, 0.99));
        row.forEach((cell, j) =>
          text(
            cell,
            j ? 568 - w * (headers.length - 1 - j) : 44,
            top + 14,
            9.5,
            i === 0 ? muted : j === headers.length - 1 ? blue : ink,
            i === 0 || !j,
            j ? w - 10 : 234,
            j !== 0,
          ),
        );
      }
      if (!rows.length) text("No activity in this period", 44, y + 37, 10, muted);
    }
    rect(0, 0, 612, 104, ink);
    rect(0, 0, 7, 104, sky);
    text("V A N T A G E    /    M O V E R S", 34, 29, 10, sky, true);
    text(index === 1 ? "Performance report" : "People & channels", 34, 62, 24, white, true);
    text(
      r.unit.toUpperCase() +
        "  /  " +
        (r.current.range.partial ? "Through " + stamp(r.current.range.cutoff) : "Completed period"),
      34,
      85,
      10,
      sky,
    );
    text(period(r.current.range), 578, 54, 13, white, true, 220, true);
    text("Frozen " + stamp(r.observed), 578, 78, 9, sky, false, 220, true);
    if (index === 1) {
      text("Sales activity", 34, 138, 15, ink, true);
      text(
        comparable
          ? "Compared with " + period(r.prior.range) + (r.prior.range.partial ? " at the same local time" : "")
          : "Comparison window has incomplete coverage",
        578,
        137,
        9,
        muted,
        false,
        385,
        true,
      );
      (["leads", "bookings", "cancellations", "net"] as const).forEach((key, i) => {
        const x = 34 + i * 138;
        rect(x, 155, 130, 80, i === 3 ? pale : rgb(0.96, 0.97, 0.99));
        text(["Leads", "Bookings", "Cancellations", "Net bookings"][i], x + 10, 174, 10, muted, true);
        text(fmt(a[key]), x + 10, 201, 22, blue, true, 110);
        text(comparable ? "Previous   " + fmt(b[key]) : "No baseline", x + 10, 222, 10, muted);
      });
      text("Lead arrivals by " + { day: "hour", week: "day", month: "day", year: "month" }[r.unit], 34, 274, 14, ink, true);
      text("Selected", 426, 273, 10, blue, true);
      text("Previous", 512, 273, 10, muted);
      const high = Math.max(1, ...r.current.series, ...r.prior.series);
      const step = 518 / Math.max(1, r.current.series.length);
      rect(34, 393, 544, 1);
      r.current.series.forEach((v, i) => {
        const x = 46 + i * step,
          w = Math.min(24, step * 0.4);
        const h = (94 * v) / high,
          prev = comparable ? (94 * (r.prior.series[i] ?? 0)) / high : 0;
        rect(x, 393 - h, w, h, blue);
        rect(x + w, 393 - prev, w, prev, sky);
        if (i % Math.ceil(r.current.series.length / 9) === 0) text(String(r.unit === "day" ? i : i + 1), x, 408, 8, muted);
      });
      text(
        "Eligible lead cohort   /   " +
          fmt(a.converted) +
          " of " +
          fmt(a.eligible) +
          " booked through cutoff" +
          (a.eligible ? " (" + ((100 * a.converted) / a.eligible).toFixed(1) + "%)" : ""),
        34,
        440,
        11,
        ink,
        true,
      );
      text("Sales amounts and acquisition costs", 34, 482, 14, ink, true);
      table(
        498,
        ["USD", "Selected", "Previous"],
        (["binder", "deposits", "refunds", "spend"] as const).map((key, i) => [
          ["Binder", "Deposits", "Refunds", "Lead spend"][i],
          usd(a[key]),
          comparable ? usd(b[key]) : "Unavailable",
        ]),
      );
      text(fmt(a.unpriced) + " unpriced or unmapped leads excluded from spend.", 34, 627, 10, muted);
      text("Net bookings subtracts cancellation events by cancellation date from bookings by book date.", 34, 649, 10, muted);
      text("Text activity", 34, 685, 14, ink, true);
      table(
        697,
        ["Successful sends", "Failures", "Skipped", "Deferred"],
        [
          [
            fmt(r.current.texts?.sent),
            fmt(r.current.texts?.failed),
            fmt(r.current.texts?.skipped),
            fmt(r.current.texts?.deferred),
          ],
        ],
      );
    } else {
      text("Sales reps", 34, 139, 15, ink, true);
      text("Top six by allocated binder", 578, 138, 10, muted, false, 240, true);
      table(
        155,
        ["Agent", "Bookings", "Allocated binder"],
        r.reps.map((rep) => [rep.name, fmt(rep.bookings), usd(rep.binder)]),
      );
      text("Split bookings count for each participating agent.", 34, 322, 10, muted);
      text("Lead sources", 34, 355, 15, ink, true);
      text("Top six by eligible leads", 578, 354, 10, muted, false, 240, true);
      table(
        370,
        ["Company", "Eligible", "Converted", "Spend"],
        r.sources.map((s) => [s.name, fmt(s.leads), fmt(s.converted), usd(s.spend)]),
      );
      text("Websites", 34, 554, 15, ink, true);
      table(
        569,
        ["Property", "Visitors", "Recorded forms"],
        r.sites.map((s) => [s.site, fmt(s.visits), fmt(s.forms)]),
      );
      text("Traffic from Vercel Web Analytics. Forms from internal records for the same period.", 34, 737, 9, muted);
    }
    rect(34, 753, 544, 1);
    text("VANTAGE   /   INSIGHTS      " + r.report_id.slice(0, 12), 34, 772, 9, muted, true);
    text(index + " / 2", 578, 772, 10, blue, true, 50, true);
  }
  return file.save({ useObjectStreams: false });
}
