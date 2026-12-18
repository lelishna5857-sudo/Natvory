import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import nodemailer from "nodemailer";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
const env = process.env,
  app = express(),
  root = fileURLToPath(new URL(".", import.meta.url));
process.umask(0o077);
const directory = env.DATA_DIR || root + "data";
mkdirSync(directory, { recursive: true });
const db = new DatabaseSync(directory + "/school.db");
db.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS products(slug TEXT PRIMARY KEY,content TEXT);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,contact TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY,product TEXT REFERENCES products(slug),customer TEXT REFERENCES users(id),amount INTEGER,revision TEXT,created INTEGER,payment TEXT UNIQUE,status TEXT DEFAULT 'pending',sent INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS enrollments(customer TEXT,product TEXT,order_id TEXT UNIQUE REFERENCES orders(id),PRIMARY KEY(customer,product));
CREATE TABLE IF NOT EXISTS versions(revision TEXT PRIMARY KEY,content TEXT);`);
const slug = "natvori-2027",
  q = (s) => db.prepare(s);
q("INSERT OR IGNORE INTO products VALUES(?,?)").run(
  slug,
  readFileSync(root + "public/content.json", "utf8"),
);
const digest = (x) => createHash("sha256").update(x).digest("hex");
function same(a, b) {
  return (
    typeof a === "string" &&
    typeof b === "string" &&
    timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)))
  );
}
const key = Buffer.from(env.DATA_KEY || "", "hex");
function seal(x) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv),
    body = Buffer.concat([c.update(JSON.stringify(x)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString("base64");
}
function open(x) {
  const bytes = Buffer.from(x, "base64"),
    c = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
  c.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([c.update(bytes.subarray(28)), c.final()]).toString(),
  );
}
const base = env.PUBLIC_ORIGIN,
  mail = env.SMTP_URL && nodemailer.createTransport(env.SMTP_URL),
  publish = env.EDITOR_TOKEN?.length >= 32 || false;
function product(s) {
  const row = q("SELECT content FROM products WHERE slug=?").get(s);
  if (!row) return null;
  const content = JSON.parse(row.content),
    revision = digest(row.content);
  const live = !!(
    env.APPROVED_REVISION === revision &&
    key.length === 32 &&
    env.TBANK_TERMINAL &&
    env.TBANK_PASSWORD &&
    mail &&
    env.MAIL_FROM &&
    /^https:\/\/[a-z0-9.-]+$/i.test(base) &&
    ["offer", "consent", "privacy", "contact", "details"].every((k) =>
      content[k]?.trim(),
    )
  );
  return { content, revision, publish, live };
}
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "upgrade-insecure-requests": null,
        "frame-ancestors": ["'self'"],
      },
    },
    strictTransportSecurity: false,
  }),
  express.json({ limit: "5mb" }),
);
app.get(["/", "/natvori", "/natvori/index.html"], (_, r) =>
  r.redirect("/" + slug),
);
app.get("/" + slug, (_, r) => r.sendFile(root + "index.html"));
app.get(
  ["/editor.html", "/natvori/editor.html", "/" + slug + "/editor"],
  (_, r) => r.sendFile(root + "editor.html"),
);
app.use("/assets", express.static(root + "public"));
for (const [path, name] of [
  ["fonts", "cormorant-garamond"],
  ["sans", "manrope"],
])
  app.use(
    "/" + path,
    express.static(root + "node_modules/@fontsource/" + name + "/files"),
  );
app.use("/api", (_, r, next) => {
  r.set("Cache-Control", "no-store");
  next();
});
app.get("/api/products/:slug", (req, r) => {
  const p = product(req.params.slug);
  return p ? r.json(p) : r.sendStatus(404);
});
const limit = rateLimit({ windowMs: 60000, limit: 30 });
app.put("/api/products/:slug", limit, (req, r) => {
  if (
    !publish ||
    !same(req.headers.authorization, "Bearer " + env.EDITOR_TOKEN)
  )
    return r.sendStatus(403);
  const p = product(req.params.slug),
    { content, revision } = req.body;
  if (!p || p.revision !== revision) return r.sendStatus(409);
  if (
    !Array.isArray(content?.blocks) ||
    !Number.isSafeInteger(content.price) ||
    content.price < 1 ||
    content.price > 1000000 ||
    content.blocks.some((o) => !/^([a-z]+[0-9]*)$/.test(o.id))
  )
    return r.sendStatus(400);
  q("UPDATE products SET content=? WHERE slug=?").run(
    JSON.stringify(content),
    req.params.slug,
  );
  r.sendStatus(200);
});
export function token(data, password) {
  const fields = { ...data, Password: password };
  delete fields.Token;
  return digest(
    Object.keys(fields)
      .sort()
      .filter((k) => typeof fields[k] !== "object")
      .map((k) => String(fields[k]))
      .join(""),
  );
}
async function bank(method, fields) {
  const body = { TerminalKey: env.TBANK_TERMINAL, ...fields };
  body.Token = token(body, env.TBANK_PASSWORD);
  const response = await fetch("https://securepay.tinkoff.ru/v2/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();
  if (!response.ok || data.Success !== true) throw Error("Bank request failed");
  return data;
}
app.post("/api/products/:slug/orders", limit, async (req, r) => {
  const s = req.params.slug,
    p = product(s);
  if (!p?.live || req.body?.revision !== p.revision) return r.sendStatus(409);
  const { email, person, offer, consent } = req.body;
  if (
    typeof email !== "string" ||
    email.length > 200 ||
    !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ||
    typeof person !== "string" ||
    !person.trim() ||
    person.length > 80 ||
    offer !== "on" ||
    consent !== "on"
  )
    return r.sendStatus(400);
  const customer = createHmac("sha256", key)
      .update(email.toLowerCase())
      .digest("hex"),
    id = randomBytes(16).toString("hex"),
    amount = p.content.price * 100;
  q("INSERT OR IGNORE INTO users VALUES(?,?)").run(
    customer,
    seal({ email, person }),
  );
  q(
    "INSERT OR IGNORE INTO versions SELECT ?,content FROM products WHERE slug=?",
  ).run(p.revision, s);
  q(
    "INSERT INTO orders(id,product,customer,amount,revision,created) VALUES(?,?,?,?,?,?)",
  ).run(id, s, customer, amount, p.revision, Date.now());
  const back = base + "/" + s + "?order=" + id;
  const description = p.content.blocks
    .find((x) => x.id === "hero")
    .title.replaceAll("\n", " ");
  const fields = {
    Amount: amount,
    OrderId: id,
    Description: description,
    PayType: "O",
    NotificationURL: base + "/api/tbank",
    SuccessURL: back,
    FailURL: back,
  };
  if (env.TAXATION && env.VAT)
    fields.Receipt = {
      Email: email,
      Taxation: env.TAXATION,
      Items: [
        {
          Name: description,
          Price: amount,
          Quantity: 1,
          Amount: amount,
          Tax: env.VAT,
          PaymentMethod: "full_prepayment",
          PaymentObject: "service",
        },
      ],
    };
  try {
    const data = await bank("Init", fields);
    if (
      !data.PaymentId ||
      !/^https:\/\//.test(data.PaymentURL) ||
      Number(data.Amount) !== amount ||
      data.OrderId !== id
    )
      throw Error();
    q("UPDATE orders SET payment=? WHERE id=?").run(String(data.PaymentId), id);
    r.json({ url: data.PaymentURL });
  } catch {
    q("UPDATE orders SET status='failed' WHERE id=?").run(id);
    r.sendStatus(502);
  }
});
function confirm(fields) {
  const o = q("SELECT * FROM orders WHERE id=?").get(fields.OrderId);
  if (
    !o ||
    !o.payment ||
    o.payment !== String(fields.PaymentId) ||
    o.amount !== Number(fields.Amount) ||
    fields.TerminalKey !== env.TBANK_TERMINAL
  )
    return false;
  if (
    fields.Status === "CONFIRMED" &&
    fields.Success === true &&
    o.status !== "refunded"
  ) {
    db.exec("BEGIN IMMEDIATE");
    try {
      q("UPDATE orders SET status='paid' WHERE id=?").run(o.id);
      q("INSERT OR IGNORE INTO enrollments VALUES(?,?,?)").run(
        o.customer,
        o.product,
        o.id,
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  } else if (
    ["REJECTED", "CANCELED", "DEADLINE_EXPIRED", "REVERSED"].includes(
      fields.Status,
    )
  )
    q("UPDATE orders SET status='failed' WHERE id=? AND status='pending'").run(
      o.id,
    );
  else if (fields.Status === "REFUNDED" && fields.Success === true) {
    q("UPDATE orders SET status='refunded' WHERE id=?").run(o.id);
    q("DELETE FROM enrollments WHERE order_id=?").run(o.id);
  }
  return true;
}
app.post("/api/tbank", (req, r) => {
  const b = req.body;
  if (!env.TBANK_PASSWORD || !b || !same(b.Token, token(b, env.TBANK_PASSWORD)))
    return r.sendStatus(403);
  if (!confirm(b)) return r.sendStatus(400);
  r.type("text").send("OK");
  void deliver();
});
app.get("/api/orders/:id", (req, r) => {
  const o = q("SELECT status FROM orders WHERE id=?").get(req.params.id);
  o ? r.json(o) : r.sendStatus(404);
});
let sending = false;
async function deliver() {
  if (!mail || sending) return;
  sending = true;
  try {
    for (const o of q(
      "SELECT orders.id,contact,amount,versions.content FROM orders JOIN users ON customer=users.id JOIN versions ON orders.revision=versions.revision WHERE status='paid' AND sent=0 LIMIT 20",
    ).all()) {
      try {
        const { email } = open(o.contact),
          data = JSON.parse(o.content),
          name = data.blocks
            .find((b) => b.id === "hero")
            .title.replaceAll("\n", " ");
        await mail.sendMail({
          from: env.MAIL_FROM,
          to: email,
          subject: "Регистрация подтверждена",
          text:
            name +
            "\nОплата " +
            o.amount / 100 +
            " ₽ подтверждена.\n" +
            data.contact +
            "\n" +
            (env.PARTICIPANT_INFO || ""),
        });
        q("UPDATE orders SET sent=1 WHERE id=?").run(o.id);
      } catch {
        console.error("Confirmation delivery failed");
      }
    }
  } finally {
    sending = false;
  }
}
setInterval(deliver, 60000).unref();
app.use((err, req, r, next) => r.sendStatus(err.status || 500));
export default app;
if (process.argv[1] === fileURLToPath(import.meta.url))
  app.listen(Number(env.PORT || 3000), "0.0.0.0");
