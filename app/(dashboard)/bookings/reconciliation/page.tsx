import { redirect } from "next/navigation";

export default async function RetiredCases({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await searchParams;
  const id = p.booking_id || p.booking || p.record;
  if (typeof id === "string" && /^[a-f0-9]{24}$/i.test(id)) {
    redirect("/bookings/" + id + (p.connect === "1" ? "?connect=1" : ""));
  }
  redirect(p.connect === "1" ? "/bookings?connect=1" : "/bookings?pending=1");
}
