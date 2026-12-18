# Studio research marks

On December 18, 2026 the following first-party assets were identified on each company’s official homepage, downloaded and visually checked. The bundled WebP files preserve aspect ratio and transparency, fit within 144 × 96 pixels and use lossless encoding.

| Company | Original asset | Local path under public |
| --- | --- | --- |
| [Safe Ship](https://safeshipmoving.com/) | [Red cube site icon](https://safeshipmoving.com/images/favicon-512-safeship_mark-red.png) | `vantage/safe-ship.webp` |
| [Allied](https://www.allied.com/) | [Allied header wordmark](https://www.allied.com/ResourcePackages/Allied/assets/dist/img/template/logo-allied.png) | `vantage/allied.webp` |
| [Mayflower](https://www.mayflower.com/) | [Ship site icon](https://www.mayflower.com/imgs/cropped-favicon-192x192.png) | `vantage/mayflower.webp` |

[CompetitorMark](../components/studio/competitor-mark.tsx) matches the Competitor or domain field against known company names or exact hostnames with optional www. A citation can point to another publisher, so the source link does not determine identity. Unknown names and failed loads show initials. The topic remains visible. The browser never contacts a competitor for an image.

Keep [the public asset allowlist](../server/auth/routeGuard.ts) and the [matching tests](../tests/competitor-mark.test.ts) in sync with future additions.
