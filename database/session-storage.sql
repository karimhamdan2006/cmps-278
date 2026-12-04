-- Select the application's database before running this file.

CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  expires INT UNSIGNED NOT NULL,
  data MEDIUMTEXT NOT NULL,
  INDEX sessions_expires (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
