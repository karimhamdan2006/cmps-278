const { randomBytes, timingSafeEqual } = require("node:crypto");
const { jsonError } = require("./access");

const sessionMaxAge = 8 * 60 * 60 * 1000;
const cookieName = "campus_pulse.sid";
const tokenFormat = /^[a-f0-9]{64}$/;

function createSessionMiddleware({ secret, store, production = false } = {}) {
  if (typeof secret !== "string" || Buffer.byteLength(secret) < 32) {
    throw new Error("Set SESSION_SECRET to a random value of at least 32 bytes.");
  }
  const session = require("express-session");
  if (production && (!store || store instanceof session.MemoryStore)) {
    throw new Error("Production requires a persistent session store.");
  }
  return session({
    name: cookieName,
    secret,
    store,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: production,
      sameSite: "lax",
      maxAge: sessionMaxAge
    }
  });
}

function csrfToken(req) {
  req.session.csrfToken ??= randomBytes(32).toString("hex");
  return req.session.csrfToken;
}

function requireCsrf(req, res, next) {
  const received = req.get("X-CSRF-Token");
  const expected = req.session?.csrfToken;
  if (typeof received !== "string" || received.length !== 64 || !tokenFormat.test(received) ||
      typeof expected !== "string" || expected.length !== 64 || !tokenFormat.test(expected) ||
      !timingSafeEqual(Buffer.from(received, "hex"), Buffer.from(expected, "hex"))) {
    return jsonError(res, 403, "CSRF_INVALID", "Refresh the session and try again.");
  }
  next();
}

function startAuthenticatedSession(req, user) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.user = { id: user.id, name: user.name, role: user.role };
      req.session.save((saveError) => {
        if (saveError) return reject(saveError);
        resolve();
      });
    });
  });
}

module.exports = { cookieName, sessionMaxAge, createSessionMiddleware, csrfToken, requireCsrf, startAuthenticatedSession };
