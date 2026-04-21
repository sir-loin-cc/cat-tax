# Brief V1 — Gold Tier Cats

Monetization. In jest. (The premise is that you paid one photo for admission; the upsell is a crown for admission-to-the-front.)

## What

Add a stubbed "upgrade" that promotes a cat to the top of the ledger for 24h with a crown icon and a gold border. No real payment processing in v1 — the whole flow is a deadpan joke that goes through a mocked Stripe-shaped form.

## Why

- V0 was the joke; V1 extends the joke (the meme is "pay to see cats" — the natural escalation is "pay more to pin your cat").
- Exercises the full gstack loop again with a slightly less trivial feature — schema migration, ownership check, ordering change, UI state.

## User story

Logged-in-by-cookie user who has already paid the tax can:
1. Visit `/gallery` and see their own cat (by `cid` cookie == `cats.owner`).
2. Click "UPGRADE" on their own cat.
3. See a modal with a stubbed Stripe-ish form (pre-filled, disabled-but-clickable "PAY $1.00" button).
4. Click → cat gets `promoted_until = now + 86400` and reloads.
5. Cat is now at the top of the ledger, with a ♔ crown glyph and a gold border, for 24h.

## Out of scope (v1)

- Real Stripe / payment processing.
- Subscriptions, recurring billing, refunds.
- Anti-abuse / rate limiting on promotion.
- Promoting other people's cats.
- Cancellation.
- UTC vs local timezone display niceties — all epoch math, no timezones surfaced in UI.

## Schema change

```sql
ALTER TABLE cats ADD COLUMN promoted_until INTEGER NOT NULL DEFAULT 0;
```

(Idempotent at boot — `db.exec` with `CREATE TABLE IF NOT EXISTS` flow can't ALTER. The server will do `try { ALTER … } catch (duplicate column) {}` on startup.)

## Ordering

`/api/cats` returns:

```sql
ORDER BY
  (promoted_until > strftime('%s','now')) DESC,  -- active premium first
  promoted_until DESC,                           -- among premium, freshest first
  hearts DESC,
  created_at DESC
```

## Routes

- `POST /promote/:id` — requires `paid=1` cookie AND `cid` cookie matches `cats.owner`. Sets `promoted_until = now + 86400`. Returns JSON `{ok: true, promoted_until}`. 402 if unpaid, 403 if not the owner, 404 if cat missing.
- No GET for the upgrade form — the modal is client-side only.

## UI

- Gallery ledger: promoted cats get a `.promoted` class — gold border (Tailwind `ring-2 ring-amber-400`), ♔ crown prefix on the caption.
- Each row for a cat owned by the current viewer gets an inline "UPGRADE" link (or "UPGRADED — expires …" if already promoted and still in future).
- Upgrade flow: client modal with fake Stripe copy, one POST on submit.

## Success criteria

- `POST /promote/:id` with matching cookie → 200 + cat pinned to top with crown.
- Ordering correctness: promote a lower-heart cat, verify it jumps above higher-heart cats.
- Auth: `POST /promote/:id` from a different `cid` → 403.
- Visual: crown + gold border visible in browse screenshot.
- Honesty: upgrade modal text makes clear no money changes hands.

## Design variants (see `mockups/v1/`)

Three upgrade-modal treatments, same ledger promotion behavior:

1. **Serious-Stripe** — deadpan clone of a Stripe checkout, all inputs pre-filled with nonsense, submit button live.
2. **Envelope** — "slide $1.00 under the door" slider/animation metaphor.
3. **Court subpoena** — "YOU HAVE BEEN SELECTED" wax-sealed legal summons, the joke being paying is a court-ordered privilege.

Winner implements. Others archived.
