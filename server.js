const path = require("node:path");
const express = require("express");
const { createSessionMiddleware } = require("./auth/session");
const { jsonError } = require("./auth/access");
const { mountPhaseOneRoutes } = require("./auth/routes");

function createApp({
  secret = process.env.SESSION_SECRET,
  production = process.env.NODE_ENV === "production",
  sessionStore
} = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.static(path.join(__dirname, "public")));
  app.use(createSessionMiddleware({ secret, store: sessionStore, production }));
  mountPhaseOneRoutes(app, { production });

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

if (require.main === module) {
  const port = process.env.PORT || 3000;
  createApp().listen(port, "127.0.0.1", () => {
    console.log(`Campus Pulse is running at http://127.0.0.1:${port}`);
  });
}

module.exports = { createApp };
