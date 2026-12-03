const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { readDatabaseConfig, createDatabasePool } = require("../database/pool");
const { createMySQLSessionStore } = require("../database/session-store");

async function checkDatabase() {
  const config = readDatabaseConfig();
  if (!config) throw new Error("Configure DB_NAME, DB_USER and DB_PASSWORD first.");
  const pool = createDatabasePool(config);
  const sessionId = `campus-pulse-check-${randomUUID()}`;
  let store;

  try {
    await pool.query("SELECT 1");
    store = await createMySQLSessionStore(pool);
    const session = { cookie: { expires: new Date(Date.now() + 60_000) }, probe: true };
    await store.set(sessionId, session);
    assert.equal((await store.get(sessionId))?.probe, true);
    await store.touch(sessionId, session);
    await store.destroy(sessionId);
    assert.ok(!(await store.get(sessionId)));
    console.log("MySQL connection and session create, read, touch, and delete passed.");
  } finally {
    try {
      if (store) {
        try {
          await store.destroy(sessionId);
        } finally {
          await store.close();
        }
      }
    } finally {
      await pool.end();
    }
  }
}

checkDatabase().catch((error) => {
  console.error("Database check failed:", error.code || error.name);
  if (!error.code && error.message === "Configure DB_NAME, DB_USER and DB_PASSWORD first.") {
    console.error(error.message);
  }
  process.exitCode = 1;
});
