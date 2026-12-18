# Wallet Grid

Wallet Grid is a private studio for planning painted leather wallet arrangements. The preview, PNG exports, and color reference use the same centimeter-based layout and RGB gradient sampling. The default Base and Top mask are the supplied photographs.

## Local development

Use Node 22.12 or later. Install dependencies with `npm ci`. Copy `worker/.dev.vars.example` to `worker/.dev.vars`. Choose a local owner password and a random session secret of at least 32 characters. Then run:

```sh
npm run db:local
npm run api
```

In a second terminal, run `npm run dev` and open the Vite localhost URL. Vite proxies same-origin API requests to port 8787. Wrangler stores local D1 and R2 state in its local state directory. Use `npm test` for layout, color, and image metadata tests and `npm run build` for the production frontend.

## Cloudflare deployment

The Pages frontend forwards `/api/*` to the Worker through a service binding. The Worker uses D1 for settings and session state and private R2 for image bytes. Review the account's existing Pages projects, Workers, D1 databases, and R2 buckets before provisioning. Reuse resources only if they are dedicated to Wallet Grid.

1. Authenticate Wrangler in the intended account. Create or identify the D1 database `wallet-grid-db`, R2 bucket `wallet-grid-assets`, and Pages project `wallet-grid`. Keep public bucket access disabled.
2. Put the D1 UUID in `worker/wrangler.jsonc` in place of the local placeholder. Use the actual Pages, Worker, and bucket names in the configuration if those differ.
3. Apply migrations with `npx wrangler d1 migrations apply DB --remote --config worker/wrangler.jsonc`.
4. Deploy the Worker with `npm run deploy:api`. Set secrets using `npx wrangler secret put OWNER_PASSWORD --config worker/wrangler.jsonc` and `npx wrangler secret put SESSION_SECRET --config worker/wrangler.jsonc`. Enter secret values at the prompts.
5. Build with `npm run build` and deploy with `npm run deploy:pages`. The Pages config uses the `API` service binding documented by [Cloudflare Pages](https://developers.cloudflare.com/pages/functions/bindings/#service-bindings). Open the Pages URL and sign in with the owner password.

| Setting | Purpose |
| --- | --- |
| `OWNER_PASSWORD` | Worker secret for the single owner. Choose a long, unique password. |
| `SESSION_SECRET` | Independent random Worker secret, at least 32 characters. Rotating it invalidates existing cookies. |
| `LOCAL_HTTP` | Set to `1` in local Worker development to allow the localhost cookie over HTTP. Omit in production. |
| `DB`, `ASSETS` | D1 and private R2 bindings on the Worker. |
| `API` | Pages service binding to the Worker. |

## Artwork and storage

Choose **Layered PSD** or **Layered PNG ZIP** from Studio's **Export** menu, then select **Standard** (1600 px) or **High resolution** (4000 px) on the longest side. Open the PSD as a new document. For the ZIP, import the three full-size PNGs at the same origin and stack them from bottom to top as `paint-colors.png`, `wallet-base.png`, and `top-mask.png`. The white background and paint cutouts are in Wallet Base.

Keep Base and Top mask on the same pixel canvas. An alpha cutout in the mask marks the leather that can be painted. For a Base with a transparent background, the renderer measures its visible bounds. Match the wallet width-to-height ratio to those bounds for an exact physical fit. If the ratios differ, the artwork is centered inside the configured wallet dimensions while maintaining the photograph's proportions. An opaque Base is treated as a full rectangular silhouette.

Project deletion removes Gallery and image-route access. Image objects are immutable and may be shared by duplicate projects. Replaced or unreferenced R2 objects are retained. Unsaved edits are in memory, and switching between Studio and Gallery keeps the open work in the current tab. Saved projects use a project-specific Studio link (`/studio?project=<id>`). Refreshing that link restores the last saved project; opening or refreshing a bare Studio link, the unfinished wizard, or an unavailable project returns to Gallery.
