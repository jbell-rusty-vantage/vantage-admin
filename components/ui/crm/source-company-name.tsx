import Image from "next/image";
import type { SourceCompany } from "@/lib/constants/domain";

// Company identity is presentation only. Feed names, filters and routing keep their registry values.
const brands = new Map<SourceCompany, { logo: string; company?: string }>([
  ["tbm_leads", { logo: "/companies/dashboard/10best.webp", company: "10Best" }],
  ["tbm_prime_leads", { logo: "/companies/dashboard/tbm-prime.webp" }],
  ["top10_leads", { logo: "/companies/dashboard/natural-intelligence.webp", company: "Natural Intelligence" }],
  ["get_movers_leads", { logo: "/companies/dashboard/getmovers.webp" }],
  ["best_relocation_leads", { logo: "/companies/dashboard/best-relocation.webp" }],
  ["main_site", { logo: "/companies/dashboard/vantage-mark.webp", company: "Vantage Movers" }],
]);

export function SourceCompanyName({ slug, label }: { slug: string; label: string }) {
  const brand = brands.get(slug as SourceCompany);
  if (!brand) return label;

  const showSource = brand.company && brand.company.toLowerCase() !== label.trim().toLowerCase();
  return (
    <span className="inline-flex items-center gap-2 align-middle text-left">
      <Image src={brand.logo} alt="" width={22} height={22} unoptimized className="size-[22px] shrink-0 rounded-md object-contain" />
      <span>
        {brand.company ?? label}
        {showSource && <span className="crm-text-muted block text-xs font-normal">{label}</span>}
      </span>
    </span>
  );
}
