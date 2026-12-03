-- Run as a database administrator after creating the campus_pulse database.
USE campus_pulse;

CREATE TABLE IF NOT EXISTS sessions (
  session_id VARCHAR(128) COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  expires INT UNSIGNED NOT NULL,
  data MEDIUMTEXT NOT NULL,
  INDEX sessions_expires (expires)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
