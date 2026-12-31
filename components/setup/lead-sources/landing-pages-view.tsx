/**
 * The Landing pages view of Setup → Lead sources (`?view=pages`): each public page on vantagemoves.com and the phone
 * number it shows visitors. Reference only: nothing here is editable, and it is separate from the inbound numbers,
 * which decide which calls are filed as leads.
 */
import { ExternalLink } from "lucide-react";
import { LS_COPY } from "./lead-sources-copy";

/**
 * Copied by hand from the website's code. When a landing page or its number changes, update this list and `checkedOn`
 * together with the source: `apps/clients/src/content/partners.ts` in vantage-movers-clients (the main landing page's
 * number is in `site.ts` beside it).
 */
export const LANDING_PAGES = {
  checkedOn: "December 28, 2026",
  items: [
    { name: "Main landing page", url: "https://vantagemoves.com/", phone: "(888) 477-9232" },
    { name: "Top 10", url: "https://vantagemoves.com/top10", phone: "(888) 724-0625" },
    { name: "TBM", url: "https://vantagemoves.com/tbm", phone: "(888) 316-4387" },
    { name: "TBM Prime", url: "https://vantagemoves.com/tbm-primes", phone: "(888) 308-3612" },
  ],
} as const;

export function LandingPagesView() {
  return (
    <section className="crm-card" aria-labelledby="landing-pages-title" data-testid="landing-pages">
      <div className="ls-pages__head">
        <h3 id="landing-pages-title" className="ls-flat__title">
          {LS_COPY.pagesTitle}
        </h3>
        <p>{LS_COPY.pagesIntro}</p>
      </div>
      <ul className="ls-pages">
        {LANDING_PAGES.items.map((page) => (
          <li key={page.url} className="ls-pages__row">
            <div>
              <strong className="ls-pages__name">{page.name}</strong>
              <a className="crm-link ls-pages__link" href={page.url} target="_blank" rel="noopener noreferrer">
                {page.url}
                <ExternalLink aria-hidden="true" width={14} height={14} />
              </a>
            </div>
            <span className="ls-pages__phone">{page.phone}</span>
          </li>
        ))}
      </ul>
      <div className="ls-pages__notes">
        <p>{LS_COPY.pagesNotEditable}</p>
        <p>{LS_COPY.pagesSeparate}</p>
        <p>{LS_COPY.pagesChecked(LANDING_PAGES.checkedOn)}</p>
      </div>
    </section>
  );
}
