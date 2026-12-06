# Markdown negotiation Worker

GitHub Pages serves files and can't read request headers, so it can't answer
`Accept: text/markdown`. This small Cloudflare Worker sits in front of it on
`books.criticalhits.net/*`:

- A request that prefers Markdown gets the page's existing twin
  (`/book/` → `/book/index.md`) as `text/markdown`, with `Vary: Accept`.
- Browsers, assets, form posts and anything without a twin pass straight
  through to GitHub Pages.

It costs nothing on the Workers Free plan (100,000 requests a day). No
Cloudflare Pro plan, and the "Markdown for Agents" toggle stays off: the
hand-built twins are better than an automatic HTML conversion.

## One-time setup

1. **API token.** Cloudflare dashboard → My Profile → API Tokens → Create
   Token → "Edit Cloudflare Workers" template. Limit it to this account and
   the `criticalhits.net` zone.
2. **Account ID.** Shown on the dashboard's Workers & Pages overview.
3. **Repo secrets.** GitHub → Settings → Secrets and variables → Actions →
   add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
4. **Deploy.** Actions → "Deploy Markdown Worker" → Run workflow. Later
   changes under `worker/` deploy on their own when merged to `main`.
5. **Fail open.** Cloudflare → `criticalhits.net` → Workers Routes → edit
   the `books.criticalhits.net/*` route → set the request limit failure mode
   to **Fail open**. If the free daily limit is ever hit, the site then keeps
   serving normally (just without negotiation) instead of an error page.
6. **Rescan** in Cloudflare's AI readiness Overview.

## Check it

```sh
node worker/test.mjs
curl -sI -H "Accept: text/markdown" https://books.criticalhits.net/book/
# expect: content-type: text/markdown; charset=utf-8, vary: Accept
```
