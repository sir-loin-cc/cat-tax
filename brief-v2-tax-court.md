# Brief V2 — Tax Court

Third escalation. The meme arc so far:

- V0: pay admission (one photo).
- V1: pay upgrade (pin your cat, ♔ crown, 24h).
- V2: pay dismissal (wipe complaints filed against your cat).

Hearts attract. Disputes repel. Bribery erases the record.

## What

Three mechanics, tightly linked:

1. **Dispute.** Any paid non-owner can file one dispute per cat. Toggle semantics — filing again withdraws it. (Symmetric with hearts.)
2. **Docket.** New section at the top of `/gallery` showing the top-3 most-disputed cats with a ⚠ count. Hidden when zero disputes exist.
3. **Dismiss.** Owner-only route: pay $1 (stubbed, same joke as V1) to wipe all complaints against a single cat. Modal lifts variant-3-summons from V1's archived mockups — deadpan "court ordered dismissal" wax-seal document.

## Schema

```sql
CREATE TABLE IF NOT EXISTS complaints (
  cat_id INTEGER NOT NULL,
  complainer TEXT NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
  PRIMARY KEY (cat_id, complainer),
  FOREIGN KEY (cat_id) REFERENCES cats(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_complaints_cat ON complaints(cat_id);
```

Mirrors `hearts`. One per (cat, complainer) pair. `cid` is the complainer identity.

## Routes

- `POST /dispute/:id`
  - 402 if unpaid.
  - 400 if bad id.
  - 404 if no such cat.
  - 403 if `cats.owner === cid` (can't dispute your own cat).
  - Toggle: if existing row, delete and return `{disputed: false, complaints: N}`. Otherwise insert and return `{disputed: true, complaints: N}`.
- `POST /dismiss/:id`
  - 402 if unpaid.
  - 400 if bad id.
  - 404 if no such cat.
  - 403 if `cats.owner !== cid`.
  - `DELETE FROM complaints WHERE cat_id = ?`. Returns `{ok: true, dismissed: N}`.

## `/api/cats` additions

- `complaints` (count)
- `disputed` (array of cat ids the current viewer has disputed) — parallel to existing `hearted`

## UI

### Gallery

- **Docket section** (new, above the existing "Top five — all-time"):
  - Title: "Docket — most disputed"
  - Only rendered when at least one cat has `complaints > 0`
  - Top 3, ordered by `complaints DESC, created_at DESC`
  - Same layout as the top-5 row but with a red left-border accent (`border-l-4 border-red-700`)
  - Each row shows ⚠ count instead of ♡
- **Every cat row/card** (both the top-5 and the grid):
  - New `⚠ N` action next to `♡ N`:
    - Non-owner viewing: clickable. Red when the viewer has disputed it.
    - Owner viewing their own cat: read-only label (owners can't dispute themselves).
- **Owner-only "dismiss complaints" link** appears next to the existing "upgrade" link if the cat has any complaints. Hidden when zero.

### Dismiss modal

Lift `mockups/v1/variant-3-summons.html` near-verbatim into an inline `<dialog>`. Copy tweaks:

- Title: "Motion to Dismiss"
- Body: "You, the undersigned, are hereby notified that upon remittance of $1.00, all pending complaints against {caption} shall be stricken from the record."
- Seal text: "CAT / TAX / CT."
- Button: "✍ File motion · $1.00 (not really)"
- Honesty footer: unchanged from V1 modal's deadpan disclaimer.

## Ordering

No changes to existing sort. Docket is a separate section, so it's a distinct query (or client-side filter on the same `/api/cats` response).

## Success criteria

- Dispute a cat → count goes up, badge turns red for the disputing viewer, cat may appear in docket.
- Dispute again → toggles off, badge uncolored, count goes down.
- Try to dispute own cat → 403.
- Dismiss complaints on own cat → all complaints wiped, docket re-renders.
- Dismiss complaints on someone else's cat → 403.
- Docket hidden when zero disputes system-wide.
- Summons modal renders with wax seal + small-caps title, looks like the V1 mockup.

## Non-goals (still)

Real payment, multi-user rate limiting, appeals, complaint reasons, per-complaint moderation, history of dismissed complaints.
