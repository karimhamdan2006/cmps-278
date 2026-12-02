const { readFileSync } = require("node:fs");

const settings = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_PUBLIC_KEY_PATH"];

function readDatabaseConfig(env = process.env) {
  if (settings.every((name) => env[name] === undefined)) return null;

  for (const name of ["DB_NAME", "DB_USER", "DB_PASSWORD"]) {
    if (!env[name]?.trim() || env[name].startsWith("REPLACE_WITH_")) {
      throw new Error(`Set ${name} to configure MySQL.`);
    }
  }

  const portText = env.DB_PORT ?? "3306";
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) {
    throw new Error("DB_PORT must be an integer from 1 to 65535.");
  }

  return {
    host: env.DB_HOST?.trim() || "127.0.0.1",
    port,
    database: env.DB_NAME.trim(),
    user: env.DB_USER.trim(),
    password: env.DB_PASSWORD,
    ...(env.DB_PUBLIC_KEY_PATH?.trim() && { publicKeyPath: env.DB_PUBLIC_KEY_PATH.trim() })
  };
}

function createDatabasePool({ publicKeyPath, ...config }) {
  const mysql = require("mysql2/promise");
  return mysql.createPool({
    ...config,
    serverPublicKey: publicKeyPath ? readFileSync(publicKeyPath, "utf8") : undefined,
    connectionLimit: 5,
    queueLimit: 20,
    connectTimeout: 5000
  });
}

module.exports = { readDatabaseConfig, createDatabasePool };
