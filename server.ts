import { Hono } from "hono";
import { getCookie, setCookie } from "hono/cookie";
import { Database } from "bun:sqlite";
import { randomUUID } from "node:crypto";
import { extname, join } from "node:path";
import { mkdirSync, existsSync } from "node:fs";

const ROOT = import.meta.dir;
const UPLOADS = join(ROOT, "uploads");
const PUBLIC = join(ROOT, "public");
const DB_PATH = join(ROOT, "cat-tax.db");

if (!existsSync(UPLOADS)) mkdirSync(UPLOADS, { recursive: true });

const db = new Database(DB_PATH);
db.exec(`
  CREATE TABLE IF NOT EXISTS cats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    filename TEXT NOT NULL,
    caption TEXT NOT NULL,
    owner TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now'))
  );
  CREATE TABLE IF NOT EXISTS hearts (
    cat_id INTEGER NOT NULL,
    voter TEXT NOT NULL,
    PRIMARY KEY (cat_id, voter),
    FOREIGN KEY (cat_id) REFERENCES cats(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_hearts_cat ON hearts(cat_id);
  CREATE TABLE IF NOT EXISTS complaints (
    cat_id INTEGER NOT NULL,
    complainer TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (strftime('%s','now')),
    PRIMARY KEY (cat_id, complainer),
    FOREIGN KEY (cat_id) REFERENCES cats(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_complaints_cat ON complaints(cat_id);
`);

// promoted_until column — ALTER isn't in the idempotent block because
// SQLite has no IF NOT EXISTS for columns. Swallow the duplicate-column error.
try {
  db.exec(`ALTER TABLE cats ADD COLUMN promoted_until INTEGER NOT NULL DEFAULT 0`);
} catch (e: any) {
  if (!/duplicate column/i.test(e?.message ?? "")) throw e;
}

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 8 * 1024 * 1024;
const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

function identity(c: any): string {
  let id = getCookie(c, "cid");
  if (!id) {
    id = randomUUID();
    setCookie(c, "cid", id, { path: "/", httpOnly: true, sameSite: "Lax", maxAge: 60 * 60 * 24 * 365 });
  }
  return id;
}

function paid(c: any): boolean {
  return getCookie(c, "paid") === "1";
}

const app = new Hono();

app.get("/", async (c) => {
  identity(c);
  const file = Bun.file(join(PUBLIC, "index.html"));
  return new Response(file, { headers: { "Content-Type": "text/html; charset=utf-8" } });
});

app.get("/gallery", async (c) => {
  identity(c);
  if (!paid(c)) return c.redirect("/");
  const file = Bun.file(join(PUBLIC, "gallery.html"));
  return new Response(file, { headers: { "Content-Type": "text/html; charset=utf-8" } });
});

app.post("/pay", async (c) => {
  const owner = identity(c);
  const form = await c.req.formData();
  const photo = form.get("photo");
  const caption = (form.get("caption") ?? "").toString().trim().slice(0, 120);

  if (!(photo instanceof File)) return c.text("missing photo", 400);
  if (!caption) return c.text("missing caption", 400);
  if (!ALLOWED_TYPES.has(photo.type)) return c.text("bad file type — jpg/png/webp only", 400);
  if (photo.size > MAX_BYTES) return c.text("file too large — 8 MB max", 400);

  const ext = EXT_BY_TYPE[photo.type] ?? extname(photo.name) ?? ".jpg";
  const filename = `${randomUUID()}${ext}`;
  await Bun.write(join(UPLOADS, filename), photo);

  db.run("INSERT INTO cats (filename, caption, owner) VALUES (?, ?, ?)", [filename, caption, owner]);
  setCookie(c, "paid", "1", { path: "/", sameSite: "Lax", maxAge: 60 * 60 * 24 * 365 });
  return c.redirect("/gallery");
});

app.get("/api/cats", (c) => {
  if (!paid(c)) return c.json({ error: "tax unpaid" }, 402);
  const voter = identity(c);
  const cats = db.query(`
    SELECT c.id, c.filename, c.caption, c.created_at, c.owner, c.promoted_until,
           (SELECT COUNT(*) FROM hearts h WHERE h.cat_id = c.id) AS hearts,
           (SELECT COUNT(*) FROM complaints cm WHERE cm.cat_id = c.id) AS complaints,
           (c.promoted_until > strftime('%s','now')) AS is_promoted
    FROM cats c
    ORDER BY is_promoted DESC, c.promoted_until DESC, hearts DESC, c.created_at DESC
  `).all() as Array<{ id: number; filename: string; caption: string; created_at: number; owner: string; promoted_until: number; hearts: number; complaints: number; is_promoted: number }>;
  const mine = new Set(cats.filter(r => r.owner === voter).map(r => r.id));
  const stripped = cats.map(r => ({
    id: r.id,
    filename: r.filename,
    caption: r.caption,
    created_at: r.created_at,
    hearts: r.hearts,
    complaints: r.complaints,
    promoted_until: r.promoted_until,
    is_promoted: r.is_promoted === 1,
    is_mine: mine.has(r.id),
  }));
  const hearted = (db.query("SELECT cat_id FROM hearts WHERE voter = ?").all(voter) as Array<{ cat_id: number }>).map(r => r.cat_id);
  const disputed = (db.query("SELECT cat_id FROM complaints WHERE complainer = ?").all(voter) as Array<{ cat_id: number }>).map(r => r.cat_id);
  return c.json({ cats: stripped, hearted, disputed });
});

app.post("/dispute/:id", (c) => {
  if (!paid(c)) return c.json({ error: "tax unpaid" }, 402);
  const complainer = identity(c);
  const catId = Number(c.req.param("id"));
  if (!Number.isInteger(catId) || catId <= 0) return c.json({ error: "bad id" }, 400);

  const row = db.query("SELECT owner FROM cats WHERE id = ?").get(catId) as { owner: string } | undefined;
  if (!row) return c.json({ error: "no such cat" }, 404);
  if (row.owner === complainer) return c.json({ error: "can't dispute your own cat" }, 403);

  const already = db.query("SELECT 1 FROM complaints WHERE cat_id = ? AND complainer = ?").get(catId, complainer);
  let disputed: boolean;
  if (already) {
    db.run("DELETE FROM complaints WHERE cat_id = ? AND complainer = ?", [catId, complainer]);
    disputed = false;
  } else {
    db.run("INSERT INTO complaints (cat_id, complainer) VALUES (?, ?)", [catId, complainer]);
    disputed = true;
  }
  const count = db.query("SELECT COUNT(*) AS n FROM complaints WHERE cat_id = ?").get(catId) as { n: number };
  return c.json({ complaints: count.n, disputed });
});

app.post("/dismiss/:id", (c) => {
  if (!paid(c)) return c.json({ error: "tax unpaid" }, 402);
  const voter = identity(c);
  const catId = Number(c.req.param("id"));
  if (!Number.isInteger(catId) || catId <= 0) return c.json({ error: "bad id" }, 400);

  const row = db.query("SELECT owner FROM cats WHERE id = ?").get(catId) as { owner: string } | undefined;
  if (!row) return c.json({ error: "no such cat" }, 404);
  if (row.owner !== voter) return c.json({ error: "not your cat" }, 403);

  const before = db.query("SELECT COUNT(*) AS n FROM complaints WHERE cat_id = ?").get(catId) as { n: number };
  db.run("DELETE FROM complaints WHERE cat_id = ?", [catId]);
  return c.json({ ok: true, dismissed: before.n });
});

app.post("/promote/:id", (c) => {
  if (!paid(c)) return c.json({ error: "tax unpaid" }, 402);
  const voter = identity(c);
  const catId = Number(c.req.param("id"));
  if (!Number.isInteger(catId) || catId <= 0) return c.json({ error: "bad id" }, 400);

  const row = db.query("SELECT owner FROM cats WHERE id = ?").get(catId) as { owner: string } | undefined;
  if (!row) return c.json({ error: "no such cat" }, 404);
  if (row.owner !== voter) return c.json({ error: "not your cat" }, 403);

  const promotedUntil = Math.floor(Date.now() / 1000) + 60 * 60 * 24;
  db.run("UPDATE cats SET promoted_until = ? WHERE id = ?", [promotedUntil, catId]);
  return c.json({ ok: true, promoted_until: promotedUntil });
});

app.get("/api/count", (c) => {
  const row = db.query("SELECT COUNT(*) AS n FROM cats").get() as { n: number };
  return c.json({ count: row.n });
});

app.post("/heart/:id", (c) => {
  if (!paid(c)) return c.json({ error: "tax unpaid" }, 402);
  const voter = identity(c);
  const catId = Number(c.req.param("id"));
  if (!Number.isInteger(catId) || catId <= 0) return c.json({ error: "bad id" }, 400);

  const exists = db.query("SELECT 1 FROM cats WHERE id = ?").get(catId);
  if (!exists) return c.json({ error: "no such cat" }, 404);

  const already = db.query("SELECT 1 FROM hearts WHERE cat_id = ? AND voter = ?").get(catId, voter);
  let hearted: boolean;
  if (already) {
    db.run("DELETE FROM hearts WHERE cat_id = ? AND voter = ?", [catId, voter]);
    hearted = false;
  } else {
    db.run("INSERT INTO hearts (cat_id, voter) VALUES (?, ?)", [catId, voter]);
    hearted = true;
  }
  const row = db.query("SELECT COUNT(*) AS n FROM hearts WHERE cat_id = ?").get(catId) as { n: number };
  return c.json({ hearts: row.n, hearted });
});

app.get("/uploads/:file", async (c) => {
  if (!paid(c)) return c.text("tax unpaid", 402);
  const name = c.req.param("file");
  if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(name)) return c.text("bad name", 400);
  const path = join(UPLOADS, name);
  const file = Bun.file(path);
  if (!(await file.exists())) return c.text("not found", 404);
  return new Response(file);
});

const port = Number(process.env.PORT ?? 3000);
export default { port, fetch: app.fetch };
console.log(`🐱 cat-tax listening on :${port}`);
