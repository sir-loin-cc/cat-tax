# Cat Tax — Brief

*(Output of `/office-hours`-style forcing questions, self-applied.)*

## What

A web app enforcing the internet cat-tax meme: **to see everyone else's cat, you must pay the tax (post your own cat first).** One gallery, one gate, one leaderboard.

## Why (this demo exists)

Demonstrate the gstack workflow end-to-end on a greenfield project: office-hours brief → plan review → design-shotgun variants → design-html to production → implement → QA → ship.

## Who (the imaginary user)

Someone who has been told "cat tax" in a group chat, clicks the link, and needs to post a cat before they can see the others.

## What it is *not*

- Not a social network. No follows, no feeds, no DMs.
- Not a moderation system. All cats are assumed to be cats. (v2 problem.)
- Not authenticated. A cookie is the only identity.
- Not mobile-native. Responsive web is enough.

## MVP scope (one sitting)

1. Landing page with upload form + caption.
2. Upload stores the image locally, sets a `paid` cookie, redirects to gallery.
3. Gallery shows all cats in a grid. Anyone without a `paid` cookie redirects back to the landing page.
4. Heart button on each cat. One heart per cookie per cat.
5. Leaderboard: top 5 hearted cats pinned at top of gallery.

Explicit non-goals for v0: accounts, deletes, reports, moderation, admin panel.

## Success criteria for the demo

- Repo exists with 3 mockup variants under `mockups/` (design-shotgun).
- One variant is promoted to `public/index.html` + `public/gallery.html` (design-html).
- `bun run dev` boots at localhost (and devbox env exposes it).
- A real human can pay the tax and see cats.

## Stack

- **Runtime**: Bun (already on devbox via the devcontainer_cli Ansible role).
- **Server**: Hono (minimal web framework, Bun-native).
- **Storage**: SQLite via `bun:sqlite`. One table (`cats`).
- **Images**: stored under `uploads/`, served by Hono static.
- **Frontend**: hand-written HTML + Tailwind via CDN. No build step.
- **Deploy**: the devbox env at `https://cat-tax-demo.devbox-new.joevandyk.com` reverse-proxies to the Bun dev server.

## What gstack bought us

- `office-hours` forced a 10-minute brief instead of jumping into code. (This file.)
- `design-shotgun` will produce N mockups before we commit to one.
- `design-html` will productionize the chosen mockup.
- `qa` will drive a browser through the flow before we ship.
- `ship` will gate the commit on a review.

## What gstack did *not* buy us

- The business idea. Still silly. Still our problem.
