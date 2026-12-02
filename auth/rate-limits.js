const { rateLimit } = require("express-rate-limit");
const { jsonError } = require("./access");

function limiter({ windowMs, limit, message, skip }) {
  return rateLimit({
    windowMs,
    limit,
    skip,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler(req, res) {
      return jsonError(res, 429, "RATE_LIMITED", message);
    }
  });
}

function createRateLimits() {
  const fifteenMinutes = 15 * 60 * 1000;
  return {
    credentials: limiter({
      windowMs: fifteenMinutes,
      limit: 10,
      message: "Too many sign-in or registration attempts. Try again later."
    }),
    logout: limiter({
      windowMs: fifteenMinutes,
      limit: 30,
      message: "Too many sign-out requests. Try again later."
    }),
    newSession: limiter({
      windowMs: 60 * 1000,
      limit: 30,
      message: "Too many new sessions. Try again later.",
      skip: (req) => Boolean(req.session.csrfToken || req.session.user)
    })
  };
}

module.exports = { createRateLimits };
