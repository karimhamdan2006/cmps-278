const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes } = require("node:crypto");
const test = require("node:test");
const { startAuthenticatedSession } = require("../auth/session");
const { createApp } = require("../server");

test("Express routes enforce access, CSRF, and database availability", async (t) => {
  const app = createApp({ secret: randomBytes(32).toString("hex"), production: false });
  // Supply identities only in this test application.
  app.post("/test/session/:role", async (req, res) => {
    await startAuthenticatedSession(req, { id: 1, name: "Example", role: req.params.role });
    res.sendStatus(204);
  });

  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  const get = (path, options) => fetch(base + path, options);
  const firstCookie = (response) => response.headers.get("set-cookie").split(";")[0];

  async function getSession(cookie) {
    const response = await get("/api/session", { headers: cookie ? { cookie } : {} });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    return {
      user: (await response.json()).user,
      cookie: cookie || firstCookie(response),
      token: response.headers.get("x-csrf-token")
    };
  }

  function write(path, method, body, { cookie, token } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (cookie) headers.cookie = cookie;
    if (token) headers["X-CSRF-Token"] = token;
    return get(path, { method, headers, body: JSON.stringify(body) });
  }

  for (const [path, heading] of [["/", "Campus Pulse"], ["/signin", "Sign in"], ["/register", "Register"]]) {
    const response = await get(path);
    assert.equal(response.status, 200);
    assert.ok((await response.text()).includes(`<h1>${heading}</h1>`));
  }
  assert.equal((await get("/admin.html")).status, 404);
  const redirect = await get("/admin", { redirect: "manual" });
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get("location"), "/signin");

  const anonymous = await getSession();
  assert.equal(anonymous.user, null);
  assert.match(anonymous.token, /^[0-9a-f]{64}$/);
  const input = { name: "Student", email: "student@example.edu", password: "example password" };
  assert.equal((await write("/api/auth/register", "POST", input)).status, 403);
  assert.equal((await write("/api/auth/register", "POST", {}, anonymous)).status, 400);
  const login = await write("/api/auth/login", "POST", input, anonymous);
  assert.equal(login.status, 503);
  assert.equal((await login.json()).error.code, "DATABASE_UNAVAILABLE");
  assert.equal((await write("/api/auth/register", "POST", input, anonymous)).status, 503);
  assert.equal((await getSession(anonymous.cookie)).user, null);

  const regular = await getSession(firstCookie(await get("/test/session/user", { method: "POST" })));
  assert.equal((await get("/admin", { headers: { cookie: regular.cookie } })).status, 403);
  const admin = await getSession(firstCookie(await get("/test/session/admin", { method: "POST" })));
  assert.deepEqual(admin.user, { id: 1, name: "Example", role: "admin" });
  const adminPage = await get("/admin", { headers: { cookie: admin.cookie } });
  assert.equal(adminPage.status, 200);
  assert.equal(adminPage.headers.get("cache-control"), "no-store");
  assert.match(await adminPage.text(), /Deactivate resource/);

  const resource = { name: "Room", category: "study-area", building: "Library", description: "Quiet" };
  for (const [path, method, body] of [
    ["/api/admin/resources", "POST", resource],
    ["/api/admin/resources/2", "PATCH", { active: false }],
    ["/api/admin/reports/3", "PATCH", { action: "hide" }]
  ]) {
    assert.equal((await write(path, method, body, anonymous)).status, 401);
    assert.equal((await write(path, method, body, regular)).status, 403);
    assert.equal((await write(path, method, body, { ...admin, token: anonymous.token })).status, 403);
    assert.equal((await write(path, method, body, admin)).status, 503);
  }
  assert.equal((await write("/api/admin/reports/0", "PATCH", { action: "hide" }, admin)).status, 400);

  assert.equal((await write("/api/auth/logout", "POST", {}, anonymous)).status, 401);
  const logout = await write("/api/auth/logout", "POST", {}, admin);
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie"), /^campus_pulse.sid=;/);
  assert.equal((await getSession(admin.cookie)).user, null);
});
