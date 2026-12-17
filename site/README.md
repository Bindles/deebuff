# Deebuff public site

A static, single-page site for Deebuff. It loads only local static assets and the fictional
weekend fixture copied to `public/data/weekend.json`. It has no backend, no sign-in,
no tracking and no external requests.

- Production: https://dee-zj4175.freebuff.site
- Preview: https://dee-zj4175-preview.freebuff.site
- Site name: `dee`
- Site ID: `ca186d06-2397-49ad-8c93-092b073a92c3` (also in `site.json`)

## Files

- `public/index.html`, `public/style.css`, `public/app.js` — the page and its interactive
  weekend board.
- `public/data/weekend.json` — copy of `fixtures/weekend/weekend.json`; regenerate it with
  `cp fixtures/weekend/weekend.json site/public/data/weekend.json` after changing the
  fixture.
- `public/favicon.svg` — the Deebuff mark.
- `worker.mjs` — serves static assets through `env.ASSETS`, adds a strict
  Content-Security-Policy and other security headers, and rejects methods other than
  GET and HEAD with 405.
- `wrangler.jsonc` — local Worker configuration for `wrangler dev`.
- `deploy.json` — Sites deploy manifest. It uploads `worker.mjs` and the files in `public`.
- `site.json` — the Sites site ID and URLs. The ID is public metadata, not a secret.

## Local test

```sh
npx --yes wrangler@4.173.1 dev --config site/wrangler.jsonc --ip 127.0.0.1 --port 8787
```

Then open `http://127.0.0.1:8787/` and check:

- `/`, `/style.css`, `/app.js`, `/favicon.svg` and `/data/weekend.json` return 200.
- A missing path returns 404.
- The response has the Content-Security-Policy, Referrer-Policy, X-Content-Type-Options and
  Permissions-Policy headers.
- The board renders 6 projects, 6 lanes, 3 devices and the pending Fieldnotes decision.
- Search filters the cards, selecting a card updates the detail panel, and the decision
  options show their consequence text.
- The console has no errors and the network log shows only local files.
- At 390 px width the page does not scroll sideways.
- `node --check site/worker.mjs` and `node --check site/public/app.js` pass.

The page imports no external fonts, scripts or images. Keep it that way. Do not put real
machine data, private profiles, pairing commands or credentials in this folder.

On the live host, the Cloudflare edge can add Cloudflare's analytics beacon script
(`static.cloudflareinsights.com`) to the HTML. The strict Content-Security-Policy blocks
that script, so the browser console shows one blocked-script message and no analytics
request is made. Keep the CSP strict; do not allow the beacon.

## Deploy

Deploy from the repository root with the Sites tools using `site/deploy.json` against the
site ID in `site.json`.

1. Deploy the `preview` environment and open `https://dee-zj4175-preview.freebuff.site`.
   Check the page, assets, snapshot and headers.
2. Deploy the `production` environment, then set production to published.
3. Inspect the site to confirm production is published, then open
   `https://dee-zj4175.freebuff.site` and check it again.
4. Commit and push the site files to `main`.
