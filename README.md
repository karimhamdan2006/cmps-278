# Campus Pulse

Campus Pulse is a CMPS 278 project for finding campus resources using recent reports, community votes, and recommendations. It uses Node.js 22, Express, vanilla JavaScript, and MySQL 8.4.

## Local setup

From a clean checkout, run `npm ci`. On Windows PowerShell, use `npm.cmd` if script execution policy blocks `npm`. Start the MySQL service, then open a MySQL administrator session from the repository root so the relative `SOURCE` paths resolve. Enter the administrator password at the client prompt.

```text
mysql --user=root --password
```

On Windows, use the full path to `mysql.exe` if it is missing from PATH, for example `C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe`.

```sql
CREATE DATABASE IF NOT EXISTS campus_pulse CHARACTER SET utf8mb4;
USE campus_pulse;
SOURCE database/schema.sql
SOURCE database/session-storage.sql
SELECT COUNT(*) AS existing_resources FROM resources;
```

Run the seed once on an empty directory. If the query returns a nonzero count, inspect the existing resources before deciding whether anything needs to be added. The seed inserts 12 rows.

```sql
SOURCE database/seed-resources.sql
```

Use the existing local application user. For a fresh installation where the user does not exist, run `CREATE USER 'campus_pulse_app'@'127.0.0.1' IDENTIFIED BY RANDOM PASSWORD;` once and save the generated password privately. The following grants also extend an existing account without changing its password.

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON campus_pulse.sessions TO 'campus_pulse_app'@'127.0.0.1';
GRANT SELECT, INSERT ON campus_pulse.users TO 'campus_pulse_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON campus_pulse.resources TO 'campus_pulse_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON campus_pulse.reports TO 'campus_pulse_app'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE ON campus_pulse.votes TO 'campus_pulse_app'@'127.0.0.1';
```

For a new installation, copy `.env.example` to `.env` and fill in the database settings and a stable, random session secret of at least 32 bytes. Keep the values private. Reuse an existing `.env` if it already points at this database.

For local TCP connections using MySQL's default `caching_sha2_password` authentication, pin the server's RSA public key so a restart or cache miss does not cause `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. Obtain a trusted copy of the server's `public_key.pem` from the database administrator, or run `SHOW GLOBAL STATUS LIKE 'Caching_sha2_password_rsa_public_key';` over an existing trusted connection to that server. Save only the returned PEM public key in `mysql-server-public.pem` and set `DB_PUBLIC_KEY_PATH=mysql-server-public.pem` in `.env`. Both files are ignored. Refresh the pin if the server key changes. The pin protects the password exchange; local TCP queries themselves are not encrypted by RSA.

```text
npm test
npm run check:db
npm start
```

The DB check creates, reads, refreshes, and removes a temporary session. Open http://127.0.0.1:3000. With no `DB_*` values, local development can start with in-memory sessions and show the pages. Application operations require MySQL.

### Provision the first administrator

Register a dedicated account through `/register` so the application hashes the password. In a private MySQL administrator session, locate that account and verify its ID, name, and email. Substitute the verified ID and registered email in the second statement. The runtime application account has no permission to update user roles.

```sql
USE campus_pulse;
SELECT id, name, email, role FROM users WHERE email = 'admin@example.edu';
UPDATE users SET role = 'admin'
  WHERE id = 123 AND email = 'admin@example.edu' AND role = 'user';
SELECT ROW_COUNT() AS promoted_accounts;
```

Confirm one row was promoted. Sign out if the account is already signed in, then sign back in to establish an admin session.

## Railway setup

Use the existing Express and MySQL services in the same environment. Select the configured Railway database in the MySQL client and run both schema files and the one-time resource seed in that database. The SQL files use the current database. If using a separate runtime account, grant the same table permissions shown above with the Railway database and runtime account names.

Set `NODE_ENV=production` and a stable private `SESSION_SECRET` on the Express service. Let Railway supply `PORT` and use `npm start` as the start command.

| Express setting | Railway MySQL service variable |
| --- | --- |
| `DB_HOST` | `MYSQLHOST` (private hostname) |
| `DB_PORT` | `MYSQLPORT` |
| `DB_NAME` | `MYSQLDATABASE` |
| `DB_USER` | `MYSQLUSER`, or the restricted runtime user |
| `DB_PASSWORD` | `MYSQLPASSWORD`, or the restricted runtime user's private password |

Use Railway's service reference variables for the values from MySQL. After deployment, open the public HTTPS domain and check that sign-in survives navigation, report submission succeeds, and the dashboard updates. The Git and Railway ignore files exclude local environment and key files from the normal upload workflow.

For Railway MySQL, obtain that database server's RSA public key over a trusted administrator connection using the same status query. Set `DB_PUBLIC_KEY` on the Express service to the complete multiline PEM, including its begin and end lines. Use the Railway database's own public key and keep the application and database in the same private network. The application accepts either `DB_PUBLIC_KEY` or `DB_PUBLIC_KEY_PATH`.

On Railway, production listens on `0.0.0.0` and trusts one proxy hop for the public HTTP edge. Serve the app through that HTTPS edge and keep direct app access limited to trusted services. The production session cookie is Secure, HttpOnly, and SameSite=Lax. Test registration, sign-in, an authenticated report, and logout through the public HTTPS URL.

Deploy from the reviewed Git revision or a clean export of it. For CLI uploads, keep the default ignore behavior. Git and Railway ignore local environment files and key files. Package the submission ZIP from tracked source after reviewing the file list.

## Reports and verification

The directory, dashboard, reports, and recommendation options use same-origin JSON endpoints. Writes use the CSRF header from `GET /api/session`. Login and registration share a limit of 10 attempts per IP per 15 minutes. The limits use process memory.

The estimator weights observations by freshness and votes. Reports expire at 120 minutes for current estimates and remain in history. Recommendations explain their scores using the weighted share of the requested condition.

For acceptance testing, use two regular accounts and one administrator. Check invalid login, signed-out report rejection, invalid conditions, duplicate reporting, self-vote rejection, changing a vote, and recommendation order. In a disposable test database, use a 121-minute-old report to check that it remains in history while the current estimate becomes Unknown. Verify live dashboard updates, map filters, mobile layout, and resource and report administration.

## Submission package

After committing the reviewed release, export the approved commit as a ZIP using `git archive --format=zip --output=../Campus-Pulse.zip HEAD`. Include the GitHub link, the public application URL, the contribution spreadsheet, and the 15–20 minute recording or a shareable link. The source archive should include the SQL scripts, tests, lockfile, README, and placeholder `.env.example`.
