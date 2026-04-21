# Cat Tax

> You want to see everyone else's cats? Post yours first.

A tiny demo app enforcing the internet cat-tax meme. Built end-to-end via the
[gstack](https://github.com/garrytan/gstack) workflow on Joe's devbox:
office-hours brief → design-shotgun variants → design-html → implement → QA → ship.

See [`brief.md`](./brief.md) for the spec and [`mockups/`](./mockups/) for the three
variants. The promoted design is variant-2 (minimalist/deadpan) — see
[`public/index.html`](./public/index.html) and [`public/gallery.html`](./public/gallery.html).

## Stack

- [Bun](https://bun.sh) runtime
- [Hono](https://hono.dev) web framework
- SQLite via `bun:sqlite`
- Hand-written HTML + Tailwind CDN — no build step

## Run it

```bash
bun install
bun run dev
# → http://localhost:3000
```

Data lives in `./cat-tax.db` (SQLite) and `./uploads/` (images). Both are
gitignored.

## Flow

1. `GET /` — landing page. Anonymous cookie `cid` is set.
2. `POST /pay` — upload photo + caption. Sets `paid=1` cookie. Redirects to gallery.
3. `GET /gallery` — grid of all cats. Requires `paid=1` or redirects home.
4. `POST /heart/:id` — toggle one heart per cookie per cat.
5. `GET /uploads/:file` — serves images, gated on `paid=1`.

## Non-goals (v0)

No accounts, no moderation, no deletes, no feeds, no DMs. A cookie is the only
identity.
