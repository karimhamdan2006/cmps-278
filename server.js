const { once } = require("node:events");
const path = require("node:path");
const express = require("express");
const { createSessionMiddleware } = require("./auth/session");
const { jsonError } = require("./auth/access");
const { mountAccountRoutes } = require("./auth/routes");
const { readDatabaseConfig, createDatabasePool } = require("./database/pool");
const { mountReportRoutes } = require("./reports/routes");
const { createMySQLSessionStore } = require("./database/session-store");

function createApp({
  secret = process.env.SESSION_SECRET,
  production = process.env.NODE_ENV === "production",
  trustProxy = production && Boolean(process.env.RAILWAY_ENVIRONMENT_ID) ? 1 : false,
  sessionStore,
  pool
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", trustProxy);
  app.use(express.static(path.join(__dirname, "public")));
  app.use(createSessionMiddleware({ secret, store: sessionStore, production }));
  mountAccountRoutes(app, { production, pool });
  mountReportRoutes(app, pool);

  app.use("/api", (req, res) => jsonError(res, 404, "NOT_FOUND", "API endpoint not found."));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.type === "entity.parse.failed") {
      return jsonError(res, 400, "INVALID_JSON", "Send valid JSON.");
    }
    if (error.status === 413) {
      return jsonError(res, 413, "BODY_TOO_LARGE", "Request body is too large.");
    }
    if (error.status === 415) {
      return jsonError(res, 415, "UNSUPPORTED_BODY", "Request body encoding is not supported.");
    }
    console.error("Campus Pulse request failed", error.code || error.name);
    return jsonError(res, 500, "INTERNAL_ERROR", "The request could not be completed.");
  });
  return app;
}

async function startServer() {
  const config = readDatabaseConfig();
  const pool = config && createDatabasePool(config);
  const port = process.env.PORT || 3000;
  const host = process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1";
  let sessionStore;

  try {
    if (pool) sessionStore = await createMySQLSessionStore(pool);
    const server = createApp({ sessionStore, pool }).listen(port, host);
    await once(server, "listening");
    console.log(`Campus Pulse is listening on ${host}:${server.address().port}`);
    console.log(sessionStore ? "Sessions use MySQL." : "Sessions use local development memory.");
  } catch (error) {
    try {
      if (sessionStore) await sessionStore.close();
    } finally {
      if (pool) await pool.end();
    }
    throw error;
  }
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error("Campus Pulse could not start:", error.code || error.message);
    process.exitCode = 1;
  });
}

module.exports = { createApp };
