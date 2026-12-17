# Dashboard company logos

The [source name component](../components/ui/crm/source-company-name.tsx) uses the registry company slug. The original source label stays visible under the company name. Unknown sources and non-company categories retain their supplied text.

| Registry key | Display and artwork |
| --- | --- |
| top10_leads | [Natural Intelligence](https://www.naturalint.com/) identifies Top10.com as its comparison site. The icon comes from its [corporate SVG](https://www.naturalint.com/wp-content/themes/ni-2022/images/logo-footer-blk.svg). |
| tbm_leads | The server source config lists 10best and 10bestmovingcompanies.com as TBM aliases. [10Best](https://10bestmovingcompanies.com/) displays the BestMoving mark in the website repository’s tbm_leads.svg. |
| tbm_prime_leads | The website’s tbm_prime_leads.svg supplies the Top10Movers truck. Keep the registry label until the parent company is confirmed. |
| get_movers_leads | The website’s getmovers.svg supplies the GetMovers truck. |
| best_relocation_leads | [BestRelocation site icon](https://bestrelocation.com/bestrelocation/images/favicon.png) for historical rows. |
| main_site | Existing Vantage Movers mark in Admin. |
| Granot connection | [Granot wordmark](https://www.granot.com/assets/images/logo.png) from the software vendor. |

Website originals live under vantage-movers-clients/apps/main-site/public/partnerlogos. Company aliases are in vantage-movers-server/src/config/domain/sources.ts. Admin serves local assets so dashboard requests stay on the Admin origin.

## Harbor Blue preview

The dashboard uses illustrated adaptations in `public/companies/dashboard/` with the original filenames ending in `.webp`. Granot uses the first G tile alongside the connection title. Keep the originals above for official artwork.

The nine portraits in `public/vantage/outreach-avatars-v2/` match trimmed, case-insensitive display names through `RepPortrait`. House and Rusty share the house icon. Unmatched names retain their initials. All 16 preview assets are 256 × 256 WebP files.
