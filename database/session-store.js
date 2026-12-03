const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const { sessionMaxAge } = require("../auth/session");

async function createMySQLSessionStore(pool) {
  // Verify the database and table before accepting HTTP requests.
  await pool.query("SELECT session_id, expires, data FROM sessions LIMIT 0");
  const store = new MySQLStore({
    createDatabaseTable: false,
    expiration: sessionMaxAge
  }, pool);
  await store.onReady();
  return store;
}

module.exports = { createMySQLSessionStore };
