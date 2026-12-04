const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const test = require("node:test");
const { createDatabasePool, readDatabaseConfig } = require("../database/pool");
const { createMySQLSessionStore } = require("../database/session-store");
const { createApp } = require("../server");

test("database settings allow memory mode or require complete application credentials", () => {
  assert.equal(readDatabaseConfig({}), null);
  assert.throws(() => readDatabaseConfig({ DB_HOST: "127.0.0.1" }), /DB_NAME/);
  const env = { DB_NAME: "campus_pulse", DB_USER: "app", DB_PASSWORD: " test value " };
  assert.deepEqual(readDatabaseConfig(env), {
    host: "127.0.0.1",
    port: 3306,
    database: "campus_pulse",
    user: "app",
    password: " test value "
  });
  assert.equal(readDatabaseConfig({ ...env, DB_PORT: "3307" }).port, 3307);
  assert.throws(() => readDatabaseConfig({ ...env, DB_PORT: "65536" }), /DB_PORT/);
  assert.throws(() => readDatabaseConfig({ ...env, DB_PASSWORD: "REPLACE_WITH_VALUE" }), /DB_PASSWORD/);
  assert.equal(readDatabaseConfig({ ...env, DB_PUBLIC_KEY_PATH: " mysql.pem " }).publicKeyPath, "mysql.pem");
  assert.equal(readDatabaseConfig({ ...env, DB_PUBLIC_KEY: " key " }).publicKey, "key");
  assert.throws(() => readDatabaseConfig({ ...env, DB_PUBLIC_KEY: "key", DB_PUBLIC_KEY_PATH: "mysql.pem" }), /Set only one/);
  assert.throws(() => createDatabasePool({ ...readDatabaseConfig(env), publicKey: "wrong format" }), /RSA public key/);
});

test("the persistent store uses the supplied pool without creating tables", async () => {
  const queries = [];
  const pool = { async query(sql) { queries.push(sql); return [[], []]; } };
  const store = await createMySQLSessionStore(pool);
  try {
    assert.deepEqual(queries, ["SELECT session_id, expires, data FROM sessions LIMIT 0"]);
    assert.equal(store.connection, pool);
    assert.equal(store.options.createDatabaseTable, false);
  } finally {
    await store.close();
  }
});

test("the session and credential limits return 429 without changing the session contract", async (t) => {
  const app = createApp({ secret: randomBytes(32).toString("hex"), production: false });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  const firstSession = await fetch(base + "/api/session");
  const cookie = firstSession.headers.get("set-cookie").split(";")[0];
  const token = firstSession.headers.get("x-csrf-token");
  assert.deepEqual(await firstSession.json(), { user: null });

  for (let i = 0; i < 29; i++) {
    const response = await fetch(base + "/api/session");
    assert.equal(response.status, 200);
    await response.json();
  }
  const blockedSession = await fetch(base + "/api/session");
  assert.equal(blockedSession.headers.get("set-cookie"), null);
  await assertRateLimited(blockedSession);

  const existingSession = await fetch(base + "/api/session", { headers: { cookie } });
  assert.equal(existingSession.status, 200);
  assert.equal(existingSession.headers.get("x-csrf-token"), token);
  await existingSession.json();

  const headers = { cookie, "X-CSRF-Token": token, "Content-Type": "application/json" };
  for (let i = 0; i < 10; i++) {
    const route = i % 2 === 0 ? "login" : "register";
    const response = await fetch(base + "/api/auth/" + route, { method: "POST", headers, body: "{}" });
    assert.equal(response.status, 400);
    await response.json();
  }
  await assertRateLimited(await fetch(base + "/api/auth/login", { method: "POST", headers, body: "{}" }));
});

async function assertRateLimited(response) {
  assert.equal(response.status, 429);
  assert.ok(Number(response.headers.get("retry-after")) > 0);
  assert.equal((await response.json()).error.code, "RATE_LIMITED");
}
