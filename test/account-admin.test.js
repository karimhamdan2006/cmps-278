const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const test = require("node:test");
const session = require("express-session");
const { hashPassword, verifyPassword } = require("../auth/password");
const { createApp } = require("../server");

async function openApp(t, options) {
  const server = createApp({ secret: randomBytes(32).toString("hex"), ...options }).listen(0, "127.0.0.1");
  t.after(() => new Promise(resolve => server.close(resolve)));
  await once(server, "listening");
  return (path, init) => fetch(`http://127.0.0.1:${server.address().port}${path}`, init);
}

function cookieFrom(response) {
  return response.headers.get("set-cookie").split(";")[0];
}

async function getSession(request, cookie) {
  const response = await request("/api/session", { headers: cookie ? { cookie } : {} });
  assert.equal(response.status, 200);
  return {
    cookie: cookie || cookieFrom(response),
    token: response.headers.get("x-csrf-token"),
    user: (await response.json()).user
  };
}

function write(request, auth, path, method, body) {
  return request(path, {
    method,
    headers: { cookie: auth.cookie, "X-CSRF-Token": auth.token, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

test("registration writes a regular user's hash, handles duplicates, and rotates sessions on login", async t => {
  const input = { name: "Student", email: "STUDENT@example.edu", password: "sample test password", role: "admin" };
  let user;
  const pool = {
    async execute(sql, values) {
      if (sql.startsWith("INSERT")) {
        assert.equal(sql, "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'user')");
        const [name, email, password_hash] = values;
        assert.equal(name, input.name);
        assert.equal(email, "student@example.edu");
        assert.match(password_hash, /^scrypt-v1:/);
        if (user) throw Object.assign(new Error("duplicate"), { code: "ER_DUP_ENTRY" });
        user = { id: 1, name, email, password_hash, role: "user" };
        return [{ insertId: 1 }];
      }
      assert.equal(sql, "SELECT id, name, role, password_hash FROM users WHERE email = ?");
      return [values[0] === user.email ? [user] : []];
    }
  };
  const request = await openApp(t, { production: false, pool });
  const visitor = await getSession(request);
  const register = body => write(request, visitor, "/api/auth/register", "POST", body);
  const login = body => write(request, visitor, "/api/auth/login", "POST", body);

  const unauthorizedReport = await write(request, visitor, "/api/resources/2/reports", "POST", { condition: "Quiet" });
  assert.equal(unauthorizedReport.status, 401);
  assert.equal((await register(input)).status, 201);
  assert.equal(await verifyPassword(input.password, user.password_hash), true);
  assert.equal((await register(input)).status, 409);
  assert.equal((await getSession(request, visitor.cookie)).user, null);

  const wrongPassword = await login({ ...input, password: "wrong" });
  const unknownEmail = await login({ ...input, email: "unknown@example.edu" });
  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.deepEqual(await wrongPassword.json(), await unknownEmail.json());

  const authenticated = await login(input);
  assert.equal(authenticated.status, 204);
  const cookie = cookieFrom(authenticated);
  assert.notEqual(cookie, visitor.cookie);
  assert.equal((await getSession(request, visitor.cookie)).user, null);
  const account = await getSession(request, cookie);
  assert.deepEqual(account.user, { id: 1, name: "Student", role: "user" });
  assert.notEqual(account.token, visitor.token);
  const logout = (auth) => write(request, auth, "/api/auth/logout", "POST", {});
  assert.equal((await logout({ ...account, token: visitor.token })).status, 403);
  assert.equal((await logout(account)).status, 204);
  assert.equal((await getSession(request, cookie)).user, null);
});

test("administrator lists and writes share role and CSRF guards and use schema fields", async t => {
  const password = "sample admin test password";
  const passwordHash = await hashPassword(password);
  const calls = [];
  const pool = {
    async execute(sql, values) {
      if (sql.includes("FROM users")) {
        const role = values[0] === "admin@example.edu" ? "admin" : "user";
        return [[{ id: 5, name: "Example", role, password_hash: passwordHash }]];
      }
      calls.push([sql, values]);
      if (sql.startsWith("SELECT id")) return [[{ id: 2, name: "Quiet Room", active: 0 }]];
      if (sql.startsWith("SELECT r.id")) return [[{ id: 3, resource: "Quiet Room", hidden: 1 }]];
      if (sql.startsWith("INSERT")) return [{ insertId: 4 }];
      return [{ affectedRows: values.at(-1) === 99 ? 0 : 1 }];
    }
  };
  const request = await openApp(t, { production: false, pool });
  async function signIn(email) {
    const visitor = await getSession(request);
    const response = await write(request, visitor, "/api/auth/login", "POST", { email, password });
    assert.equal(response.status, 204);
    return getSession(request, cookieFrom(response));
  }
  const regular = await signIn("regular@example.edu");
  const admin = await signIn("admin@example.edu");
  const resources = "/api/admin/resources";
  const reports = "/api/admin/reports";
  const read = (url, auth) => request(url, { headers: { cookie: auth.cookie } });
  const patch = (url, body, auth = admin) => write(request, auth, url, "PATCH", body);

  assert.equal((await request(resources)).status, 401);
  assert.equal((await read(reports, regular)).status, 403);
  assert.equal((await patch(resources + "/2", { active: false }, regular)).status, 403);
  assert.equal((await patch(reports + "/3", { action: "hide" }, { ...admin, token: regular.token })).status, 403);
  assert.equal((await patch(resources + "/2", { category: "invalid" })).status, 400);
  assert.equal(calls.length, 0);

  const resourceList = await read(resources, admin);
  assert.equal(resourceList.headers.get("cache-control"), "no-store");
  assert.equal((await resourceList.json()).resources[0].active, 0);
  assert.equal((await (await read(reports, admin)).json()).reports[0].hidden, 1);

  const resource = { name: "New Room", category: "study-area", building: "Library", description: "Quiet" };
  const created = await write(request, admin, resources, "POST", resource);
  assert.equal(created.status, 201);
  assert.deepEqual(await created.json(), { id: 4 });
  assert.equal((await patch(resources + "/4", { name: "Updated" })).status, 204);
  assert.equal((await patch(resources + "/4", { active: false })).status, 204);
  assert.equal((await patch(reports + "/3", { action: "hide" })).status, 204);
  assert.equal((await patch(reports + "/3", { action: "restore" })).status, 204);
  assert.equal((await patch(resources + "/99", { name: "Missing" })).status, 404);
  assert.equal((await patch(reports + "/99", { action: "restore" })).status, 404);
  assert.deepEqual(calls.slice(2, 7), [
    ["INSERT INTO resources (name, category, building, description, features, active) VALUES (?, ?, ?, ?, ?, ?)",
      ["New Room", "study-area", "Library", "Quiet", "", true]],
    ["UPDATE resources SET name = ? WHERE id = ?", ["Updated", 4]],
    ["UPDATE resources SET active = ? WHERE id = ?", [false, 4]],
    ["UPDATE reports SET hidden = ? WHERE id = ?", [true, 3]],
    ["UPDATE reports SET hidden = ? WHERE id = ?", [false, 3]]
  ]);
});

test("production sends secure cookies through the trusted HTTPS proxy", async t => {
  const store = new session.Store();
  store.set = (id, value, callback) => callback();
  const request = await openApp(t, { production: true, trustProxy: 1, sessionStore: store });
  const direct = await request("/api/session");
  assert.equal(direct.headers.get("set-cookie"), null);
  const forwarded = await request("/api/session", {
    headers: { "X-Forwarded-Proto": "https", "X-Forwarded-For": "192.0.2.1" }
  });
  assert.equal(forwarded.status, 200);
  const cookie = forwarded.headers.get("set-cookie");
  assert.match(cookie, /; Secure/);
  assert.match(cookie, /; HttpOnly/);
  assert.match(cookie, /; SameSite=Lax/);
});
