const express = require("express");
const path = require("node:path");
const { createRateLimits } = require("./rate-limits");
const { jsonError, sessionUser, requireAuth, requireAdmin } = require("./access");
const { cookieName, csrfToken, requireCsrf, startAuthenticatedSession } = require("./session");
const { hashPassword, verifyPassword } = require("./password");
const { validateCredentials, validateResource, validateId, validateModeration } = require("./validation");

const parseJson = express.json({ limit: "16kb" });
const views = path.join(__dirname, "..", "views");

// Use a dummy hash so an unknown email still incurs the password verification cost.
const dummyHash = "scrypt-v1:" + "0".repeat(32) + ":" + "0".repeat(128);

function validatedWrite(pool, validate, action, needsId = false) {
  return async (req, res) => {
    const id = needsId ? validateId(req.params.id) : null;
    if (needsId && (id === null || id > 4294967295)) {
      return jsonError(res, 400, "INVALID_INPUT", "Enter a valid positive ID.");
    }
    if (!req.is("application/json")) {
      return jsonError(res, 415, "JSON_REQUIRED", "Send an application/json request.");
    }
    const result = validate(req.body);
    if (result.error) return jsonError(res, 400, "INVALID_INPUT", result.error);
    if (!pool) return jsonError(res, 503, "DATABASE_UNAVAILABLE", "MySQL is required for this feature.");
    return action(req, res, result.value, id);
  };
}

function mountAccountRoutes(app, { production, pool }) {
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

  app.post("/api/auth/register", limits.credentials, requireCsrf, parseJson,
    validatedWrite(pool, (body) => validateCredentials(body, true), async (req, res, { name, email, password }) => {
      const hash = await hashPassword(password);
      try {
        await pool.execute("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'user')",
          [name, email, hash]);
      } catch (error) {
        if (error.code !== "ER_DUP_ENTRY") throw error;
        return jsonError(res, 409, "EMAIL_IN_USE", "An account already exists for this email.");
      }
      return res.status(201).end();
    }));
  app.post("/api/auth/login", limits.credentials, requireCsrf, parseJson,
    validatedWrite(pool, validateCredentials, async (req, res, { email, password }) => {
      const [[user]] = await pool.execute(
        "SELECT id, name, role, password_hash FROM users WHERE email = ?", [email]);
      const matches = await verifyPassword(password, user?.password_hash ?? dummyHash);
      if (!user || !matches) return jsonError(res, 401, "INVALID_LOGIN", "Incorrect email or password.");
      await startAuthenticatedSession(req, user);
      return res.status(204).end();
    }));
  app.post("/api/auth/logout", requireAuth, limits.logout, requireCsrf, (req, res, next) => {
    req.session.destroy((error) => {
      if (error) return next(error);
      res.clearCookie(cookieName, { httpOnly: true, sameSite: "lax", secure: production, path: "/" });
      return res.sendStatus(204);
    });
  });

  app.get("/api/admin/resources", requireAdmin, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!pool) return jsonError(res, 503, "DATABASE_UNAVAILABLE", "MySQL is required for this feature.");
    const [resources] = await pool.execute("SELECT id, name, building, active FROM resources ORDER BY name, id");
    return res.json({ resources });
  });
  app.get("/api/admin/reports", requireAdmin, async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!pool) return jsonError(res, 503, "DATABASE_UNAVAILABLE", "MySQL is required for this feature.");
    const [reports] = await pool.execute(
      "SELECT r.id, s.name AS resource, r.`condition`, r.comment, r.created_at AS createdAt, r.hidden " +
      "FROM reports r JOIN resources s ON s.id = r.resource_id ORDER BY r.created_at DESC, r.id DESC");
    return res.json({ reports });
  });
  app.post("/api/admin/resources", requireAdmin, requireCsrf, parseJson,
    validatedWrite(pool, validateResource, async (req, res, resource) => {
      const { name, category, building, description, features = "", active } = resource;
      const [result] = await pool.execute(
        "INSERT INTO resources (name, category, building, description, features, active) VALUES (?, ?, ?, ?, ?, ?)",
        [name, category, building, description, features, active]);
      return res.status(201).json({ id: result.insertId });
    }));
  app.patch("/api/admin/resources/:id", requireAdmin, requireCsrf, parseJson,
    validatedWrite(pool, (body) => validateResource(body, true), async (req, res, changes, id) => {
      // The validator returns only known resource column names.
      const assignments = Object.keys(changes).map(field => field + " = ?").join(", ");
      const [result] = await pool.execute(
        "UPDATE resources SET " + assignments + " WHERE id = ?", [...Object.values(changes), id]);
      if (!result.affectedRows) return jsonError(res, 404, "RESOURCE_NOT_FOUND", "Resource not found.");
      return res.status(204).end();
    }, true));
  app.patch("/api/admin/reports/:id", requireAdmin, requireCsrf, parseJson,
    validatedWrite(pool, validateModeration, async (req, res, { action }, id) => {
      const [result] = await pool.execute("UPDATE reports SET hidden = ? WHERE id = ?", [action === "hide", id]);
      if (!result.affectedRows) return jsonError(res, 404, "REPORT_NOT_FOUND", "Report not found.");
      return res.status(204).end();
    }, true));
}

module.exports = { mountAccountRoutes };
