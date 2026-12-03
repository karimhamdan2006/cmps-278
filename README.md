# Campus Pulse

Campus Pulse is a CMPS 278 group project. The current branch contains the Express application, authentication pages, security middleware, and MySQL session infrastructure. Account creation, sign-in, and administrator writes still return HTTP 503 while the application schema is being developed.

## Local setup on Windows

Use Node.js 22, npm, and MySQL Community Server 8.4. The local instructions use MySQL 8.4.13 and PowerShell. Run the following from the repository root.

```powershell
node --version
npm.cmd --version
Get-Service MySQL84
npm.cmd ci
```

### Create the session table and application account

Use a MySQL administrator for this one-time setup. The client prompts for the root password. Enter it privately at the prompt and keep it out of commands and application configuration. Adjust the executable path if your MySQL installation is elsewhere.

```powershell
& 'C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe' --user=root --password
```

Run these commands at the MySQL prompt. Run `CREATE USER` once. MySQL displays the generated application password in the local terminal. Save it privately for `DB_PASSWORD` in the next step.

```sql
CREATE DATABASE IF NOT EXISTS campus_pulse CHARACTER SET utf8mb4;
SOURCE database/session-storage.sql

CREATE USER 'campus_pulse_app'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON campus_pulse.sessions TO 'campus_pulse_app'@'127.0.0.1';
SHOW GRANTS FOR 'campus_pulse_app'@'127.0.0.1';
EXIT;
```

The grants cover reading, creating, refreshing, and removing session records. The app account has no schema privileges. The SQL file creates only the session table.

### Configure and start

Copy the example to `.env` the first time. The PowerShell command below generates a cryptographically random session secret and writes it directly to the ignored file without printing it.

```powershell
if (Test-Path -LiteralPath .env) { throw '.env already exists' }
Copy-Item -LiteralPath .env.example -Destination .env
$campusPulseSecret = node -p "require('node:crypto').randomBytes(32).toString('hex')"
if ($LASTEXITCODE -ne 0) { throw 'Could not generate session secret' }
try {
    $campusPulseConfig = (Get-Content -Raw -LiteralPath .env).Replace('REPLACE_WITH_RANDOM_SECRET', $campusPulseSecret)
    Set-Content -LiteralPath .env -Value $campusPulseConfig -Encoding ascii -NoNewline
} finally {
    Remove-Variable campusPulseSecret,campusPulseConfig -ErrorAction SilentlyContinue
}
```

Open `.env` in your editor and replace `REPLACE_WITH_APPLICATION_PASSWORD` with the generated **application** password. Quote the value if it contains a `#` or whitespace. The example uses host `127.0.0.1`, port `3306`, database `campus_pulse`, and user `campus_pulse_app`. Keep real environment files private.

```powershell
npm.cmd run check:db
npm.cmd start
```

**Optional troubleshooting.** If the connection reports `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`, set `DB_PUBLIC_KEY_PATH` in `.env` to a readable copy of the server's trusted `public_key.pem`. Use only the public key. On Windows, the MySQL data directory may require administrator access to copy it to a location your account can read.

The database check connects using the application account and creates, reads, refreshes, and deletes a randomly named test session. It uses no campus data. On startup, Express verifies that it can reach the session table, then listens at http://127.0.0.1:3000. Open `/signin` or `/register` to view the account pages. Use Ctrl+C to stop the server.

For a quick local UI preview, launch with only a randomly generated `SESSION_SECRET` and omit all `DB_*` settings. This uses the in-memory development session store. Partial database configuration fails startup, and production requires a persistent session store.

## Tests and rate limits

Run `npm.cmd test` for the database-independent tests. They use a local Express test server and require no MySQL credentials.

Login and registration share 10 attempts per IP per 15 minutes. Logout has a separate limit of 30 per IP per 15 minutes. Creating an anonymous session is limited to 30 per IP per minute. Existing sessions can still read `GET /api/session` to obtain their CSRF token. Throttled requests return HTTP 429 and a `Retry-After` header. Counters are in process memory and reset on restart. The loopback server uses Express's default proxy configuration. Review trusted proxy settings when configuring deployment.

## Pending integration

Karim owns the users, resources, reports, and votes schema. When it is ready, the team can reuse the pool for parameterized queries and grant the application account only the permissions those queries require. The session response and CSRF header contract are unchanged.

## Reporting and recommendations

Load `database/schema.sql` into the configured MySQL database before loading the session
table or resource seed. The resources table uses the category values
`study-area`, `computer-lab`, `printer`, and `cafeteria`. The resource seed
on the directory branch should use these same values.

- `GET /api/resources/:id/reports` returns the estimated status, available
  conditions, and report history. Use the report's `active` field to show the
  latest valid reports separately from expired history. Render comments as text.
- `POST /api/resources/:id/reports` accepts `{ "condition": "Quiet", "comment": "Optional text" }`.
- `PUT /api/reports/:id/vote` accepts `{ "vote": "confirm" }` or `dispute` and
  returns the new counts. Both write endpoints use the session and CSRF token
  from `GET /api/session`. After a write, fetch the report list again to update
  history and the estimated status.
- `GET /api/recommendation-options` returns the category conditions and active
  buildings. `GET /api/recommendations` accepts `category`, `preference` and
  an optional `building` query parameter. An empty building means Any. The form
  is available at `/recommendations.html`.

The shared estimator is in `reports/status.js`. Each active report's weight
decreases linearly with age and is adjusted by its confirms and disputes.
Recommendation scores use the share of weighted reports matching the
preferred condition. Scores tied at zero place resources with current
observations before resources whose status is Unknown.
