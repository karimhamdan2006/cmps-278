const express = require("express");
const path = require("node:path");
const { createRateLimits } = require("./rate-limits");
const { jsonError, sessionUser, requireAuth, requireAdmin } = require("./access");
const { cookieName, csrfToken, requireCsrf } = require("./session");
const { validateCredentials, validateResource, validateId, validateModeration } = require("./validation");

const parseJson = express.json({ limit: "16kb" });
const views = path.join(__dirname, "..", "views");

function unavailable(res) {
  return jsonError(res, 503, "DATABASE_UNAVAILABLE", "This operation will be available after database integration.");
}

function pendingWrite(validate, needsId = false) {
  return (req, res) => {
    if (needsId && validateId(req.params.id) === null) {
      return jsonError(res, 400, "INVALID_INPUT", "Enter a valid positive ID.");
    }
    if (!req.is("application/json")) {
      return jsonError(res, 415, "JSON_REQUIRED", "Send an application/json request.");
    }
    const result = validate(req.body);
    if (result.error) return jsonError(res, 400, "INVALID_INPUT", result.error);
    return unavailable(res);
  };
}

function mountPhaseOneRoutes(app, { production }) {
  const limits = createRateLimits();

  app.get("/signin", (req, res) => res.sendFile(path.join(views, "signin.html")));
  app.get("/register", (req, res) => res.sendFile(path.join(views, "register.html")));
  app.get("/admin", (req, res) => {
    res.set("Cache-Control", "no-store");
    const user = sessionUser(req);
    if (!user) return res.redirect("/signin");
    if (user.role !== "admin") return res.status(403).send("Administrator access is required.");
    return res.sendFile(path.join(views, "admin.html"));
  });

  app.get("/api/session", limits.newSession, (req, res) => {
    res.set("Cache-Control", "no-store");
    res.set("X-CSRF-Token", csrfToken(req));
    res.json({ user: sessionUser(req) });
  });

  app.post("/api/auth/register", limits.credentials, requireCsrf, parseJson, pendingWrite((body) => validateCredentials(body, true)));
  app.post("/api/auth/login", limits.credentials, requireCsrf, parseJson, pendingWrite(validateCredentials));
  app.post("/api/auth/logout", requireAuth, limits.logout, requireCsrf, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie(cookieName, { httpOnly: true, sameSite: "lax", secure: production, path: "/" });
      return res.sendStatus(204);
    });
  });

  app.post("/api/admin/resources", requireAdmin, requireCsrf, parseJson, pendingWrite(validateResource));
  app.patch("/api/admin/resources/:id", requireAdmin, requireCsrf, parseJson,
    pendingWrite((body) => validateResource(body, true), true));
  app.patch("/api/admin/reports/:id", requireAdmin, requireCsrf, parseJson, pendingWrite(validateModeration, true));
}

module.exports = { mountPhaseOneRoutes };
