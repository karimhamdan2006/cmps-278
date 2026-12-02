const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const test = require("node:test");
const { hashPassword, verifyPassword } = require("../auth/password");
const { sessionUser, requireAdmin, requireAuth } = require("../auth/access");
const { createSessionMiddleware, csrfToken, requireCsrf, startAuthenticatedSession } = require("../auth/session");
const { validateCredentials, validateId, validateResource, validateModeration } = require("../auth/validation");

function runMiddleware(middleware, req) {
  let outcome;
  const res = {
    status(code) { outcome = code; return this; },
    json() {}
  };
  middleware(req, res, () => { outcome = "next"; });
  return outcome;
}

test("password hashes are salted and verify only the matching password", async () => {
  const password = "campus-project-example";
  const first = await hashPassword(password);
  const second = await hashPassword(password);
  assert.notEqual(first, second);
  assert.equal(await verifyPassword(password, first), true);
  assert.equal(await verifyPassword("incorrect-password", first), false);
  assert.equal(await verifyPassword(password, first + "\n"), false);
  assert.equal(await verifyPassword("ًںک€".repeat(65), first), false);
  await assert.rejects(hashPassword(""), TypeError);
});

test("auth guards distinguish anonymous, regular, and admin sessions", () => {
  const user = { id: 1, name: "Student", role: "user", passwordHash: "private" };
  const req = { session: { user } };
  assert.deepEqual(sessionUser(req), { id: 1, name: "Student", role: "user" });
  assert.equal(runMiddleware(requireAuth, req), "next");
  assert.equal(runMiddleware(requireAdmin, {}), 401);
  assert.equal(runMiddleware(requireAdmin, req), 403);
  req.session.user.role = "admin";
  assert.equal(runMiddleware(requireAdmin, req), "next");
  req.session.user.role = "invalid";
  assert.equal(runMiddleware(requireAuth, req), 401);
});

test("CSRF requires the token belonging to the current session", () => {
  const req = { session: {} };
  const token = csrfToken(req);
  assert.equal(csrfToken(req), token);
  assert.equal(runMiddleware(requireCsrf, { ...req, get: () => token }), "next");
  assert.equal(runMiddleware(requireCsrf, { ...req, get: () => undefined }), 403);
  assert.equal(runMiddleware(requireCsrf, { ...req, get: () => token + "\n" }), 403);
  assert.equal(runMiddleware(requireCsrf, { ...req, get: () => csrfToken({ session: {} }) }), 403);
});

test("authenticated session regenerates before saving the identity", async () => {
  let saved = false;
  const req = { session: { csrfToken: "old", regenerate(callback) {
    req.session = { save(done) { saved = true; done(); } };
    callback();
  } } };
  await startAuthenticatedSession(req, { id: 1, name: "Admin", role: "admin", extra: true });
  assert.equal(saved, true);
  assert.equal(req.session.csrfToken, undefined);
  assert.deepEqual(sessionUser(req), { id: 1, name: "Admin", role: "admin" });
});

test("production requires both a secret and an explicitly supplied store", () => {
  assert.throws(() => createSessionMiddleware({}), /SESSION_SECRET/);
  const secret = randomBytes(32).toString("hex");
  assert.throws(() => createSessionMiddleware({ secret, production: true }), /persistent session store/);
  const { MemoryStore } = require("express-session");
  assert.throws(() => createSessionMiddleware({ secret, production: true, store: new MemoryStore() }),
    /persistent session store/);
});

test("registration normalizes identity, preserves the password and drops extra fields", () => {
  const password = " an example password ";
  const result = validateCredentials({
    name: " Joseph ", email: " J@Example.edu ", password, role: "admin"
  }, true);
  assert.deepEqual(result.value, { name: "Joseph", email: "j@example.edu", password });
  assert.ok(validateCredentials({ email: "bad", password }).error);
  assert.ok(validateCredentials({ name: "Joseph", email: "j@example.edu", password: "short" }, true).error);
});

test("resource, moderation and ID validators enforce the provisional contract", () => {
  const resource = { name: " Room ", category: "study-area", building: "Library", description: "Quiet" };
  assert.deepEqual(validateResource(resource).value, { ...resource, name: "Room", active: true });
  assert.deepEqual(validateResource({ active: false }, true).value, { active: false });
  assert.ok(validateResource({ ...resource, category: "unknown" }).error);
  assert.ok(validateResource({ active: "false" }, true).error);
  assert.ok(validateResource({}, true).error);
  assert.equal(validateId("42"), 42);
  assert.equal(validateId("2e1"), null);
  assert.equal(validateId("9007199254740992"), null);
  assert.deepEqual(validateModeration({ action: "hide" }).value, { action: "hide" });
  assert.ok(validateModeration({ action: "delete" }).error);
});
