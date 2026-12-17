# Website Studio

Open **Workspace → Website Studio** as an Owner. Choose a Main site page and language or a landing page. Click copy or use Fields to locate content, including the search title and description. For a background image use Media → Photo placement. Preview switches off editing. Show saved compares the current draft with its base. Review changes shows a field-by-field comparison.

Save preview creates an Owner-only revision. Open saved opens the specific revision in a responsive, read-only view. Share that URL with another signed-in Owner. History can bring back the original or one of the last 50 saves as a draft. Each route and language has independent revisions, even when its initial image or wording comes from a shared source. Drafts and undo stacks live in the open Studio tab until saved. A conflicting save keeps the draft and offers a merge with explicit choices for overlapping edits.

Research is shared across pages and saved separately. Record a keyword or competitor, the source, observation date, market, volume, position, findings and any suggested wording. Leave unknown figures blank. Pin notes to keep them visible as you filter and switch pages. Try wording changes only the selected text draft and can be undone. No ranking provider, automatic collection or invented metrics.

## Storage and access

Admin's existing Mongo connection uses three dedicated collections. No new credentials are required if the configured identity has collection write access.

- `website_studio_preview_revisions` stores immutable page patches, source version, actor and time. The unique page/revision ID arbitrates concurrent writers. A fresh read checks a save before clearing the draft. Changing a page's source version requires an explicit mapping review before existing saves can be used.
- `website_studio_media` stores immutable WebP binary objects keyed by SHA-256. Input is capped at 2 MiB, decoded up to 24 MP, rotated, resized and re-encoded. The library shows the latest 250 uploads. Historical references are retained.
- `website_studio_research` stores the shared library with revision checks (500 notes or 2 MB). The Owner UI can add, edit or remove a note.

The authenticated Studio API checks the current Owner session, origin for writes, source field membership, version and image references. Static website assets under public/studio contain only source imagery. Uploaded media, edits and research require an Owner session.

## Replica boundary

The 33 local layouts cover 14 Main Site pages in English and Spanish (Home, Services, eight service details, Resources, Destinations, Moving routes, Contact) and the English landing pages Top10, TBM, TBM Prime, GetMovers and Vantage Quotes. Source snapshots came from optimized clients dc61ef0 and partner clients b986364. The generator uses rendered source content and matching unambiguous catalog IDs, with page-local keys for other fields. Fields repeated under one key on a page change together. It does not import the isolated CMS revision, live customer records, or production testimonials.

These are sandboxed, inert replicas. Forms, navigation, trackers, dialogs, carousels and other script-driven behavior do not run. Typography uses local fallbacks. Some collapsed sections are accessible through Fields. The SEO fields are drafts. No public site consumes these collections. Setup → Website retains the separate shared Optimized/Canyon editor and its own preview credentials. See the workspace website sprint plan for production release gates.

## Maintenance

To regenerate, start the optimized Main Site and partner Next dev servers on loopback ports 3581 and 3582 with VERCEL_ENV=preview, dummy API credentials and VANTAGE_API_BASE_URL pointing to a disconnected loopback port. Run `node scripts/capture-studio.mjs` from Admin with local Chrome. Inspect generated assets, fields, excluded content, layout hashes and source changes before committing. Never recapture against customer data. Test with `node --import tsx --test server/studio/studio.test.ts` and the local Playwright setup using `studio.spec.ts`. Set STUDIO_BROWSER=chrome for installed Chrome.
