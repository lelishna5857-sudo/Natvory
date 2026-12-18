import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import nodemailer from "nodemailer";
test("registration, payment verification and idempotent email", async (t) => {
  const tmp = mkdtempSync("data-test-");
  Object.assign(process.env, {
    DATA_DIR: tmp,
    TBANK_TERMINAL: "demo",
    TBANK_PASSWORD: "password",
    DATA_KEY: "12".repeat(32),
    EDITOR_TOKEN: "z".repeat(36),
    SMTP_URL: "smtp://localhost",
    MAIL_FROM: "test@example.com",
    PUBLIC_ORIGIN: "https://example.com",
    APPROVED_REVISION: "",
  });
  let sent = 0,
    init;
  nodemailer.createTransport = () => ({ sendMail: async () => sent++ });
  const { default: app, token } = await import("./server.js");
  const http = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => http.once("listening", resolve));
  t.after(() => http.close());
  const url = "http://127.0.0.1:" + http.address().port;
  const api = "/api/products/natvori-2027";
  const original = global.fetch;
  global.fetch = async (u, o) => {
    if (u.startsWith(url)) return original(u, o);
    assert.equal(u, "https://securepay.tinkoff.ru/v2/Init");
    init = JSON.parse(o.body);
    assert.equal(init.Amount, 699000);
    return Response.json({
      ...init,
      PaymentId: "1234",
      Success: true,
      PaymentURL: "https://example.com/pay",
    });
  };
  const post = (path, b, method = "POST", auth = "") =>
    fetch(url + path, {
      method,
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify(b),
    });
  const read = () => fetch(url + api).then((r) => r.json());
  const p = await read();
  assert.equal(p.live, false);
  assert.equal((await post(api + "/orders", {})).status, 409);
  for (let k of ["contact", "details", "privacy", "consent", "offer"])
    p.content[k] = "test";
  assert.equal((await post(api, p, "PUT")).status, 403);
  assert.equal(
    (await post(api, p, "PUT", "Bearer " + process.env.EDITOR_TOKEN)).status,
    200,
  );
  const { revision } = await read();
  process.env.APPROVED_REVISION = revision;
  const b = {
    person: "Test",
    email: "test@example.com",
    amount: 1,
    offer: "on",
    revision,
  };
  assert.equal((await post(api + "/orders", b)).status, 400);
  assert.equal(
    (await post(api + "/orders", { ...b, consent: "on" })).status,
    200,
  );
  const notify = {
    TerminalKey: "demo",
    Amount: 699000,
    OrderId: init.OrderId,
    Success: true,
    PaymentId: "1234",
    Status: "CONFIRMED",
  };
  const send = (x) => post("/api/tbank", { ...x, Token: token(x, "password") });
  assert.equal((await post("/api/tbank", notify)).status, 403);
  assert.equal((await send({ ...notify, Amount: 1 })).status, 400);
  assert.equal((await send({ ...notify, PaymentId: "99" })).status, 400);
  assert.equal((await send({ ...notify, Status: "AUTHORIZED" })).status, 200);
  const status = () =>
    fetch(url + "/api/orders/" + init.OrderId)
      .then((r) => r.json())
      .then((o) => o.status);
  assert.equal(await status(), "pending");
  for (let i = 0; i < 2; i++)
    assert.equal(await (await send(notify)).text(), "OK");
  assert.equal(await status(), "paid");
  assert.equal(sent, 1);
  const db = new DatabaseSync(tmp + "/school.db");
  assert.equal(db.prepare("SELECT * FROM enrollments").all().length, 1);
  assert.ok(
    !db.prepare("SELECT contact FROM users").get().contact.includes("@"),
  );
  db.close();
});
