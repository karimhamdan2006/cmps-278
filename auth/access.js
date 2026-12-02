function jsonError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } });
}

function sessionUser(req) {
  const user = req.session?.user;
  if (!user || !Number.isSafeInteger(user.id) || user.id < 1 ||
      typeof user.name !== "string" || !["user", "admin"].includes(user.role)) {
    return null;
  }
  return { id: user.id, name: user.name, role: user.role };
}

function requireAuth(req, res, next) {
  const user = sessionUser(req);
  if (!user) return jsonError(res, 401, "AUTH_REQUIRED", "Sign in to continue.");
  req.user = user;
  next();
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== "admin") {
      return jsonError(res, 403, "ADMIN_REQUIRED", "Administrator access is required.");
    }
    next();
  });
}

module.exports = { jsonError, sessionUser, requireAuth, requireAdmin };
