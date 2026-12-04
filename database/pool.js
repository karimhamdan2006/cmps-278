const { readFileSync } = require("node:fs");
const { createPublicKey } = require("node:crypto");

const settings = ["DB_HOST", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD", "DB_PUBLIC_KEY_PATH", "DB_PUBLIC_KEY"];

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

  const publicKeyPath = env.DB_PUBLIC_KEY_PATH?.trim();
  const publicKey = env.DB_PUBLIC_KEY?.trim();
  if (publicKeyPath && publicKey) {
    throw new Error("Set only one of DB_PUBLIC_KEY_PATH and DB_PUBLIC_KEY.");
  }

  return {
    host: env.DB_HOST?.trim() || "127.0.0.1",
    port,
    database: env.DB_NAME.trim(),
    user: env.DB_USER.trim(),
    password: env.DB_PASSWORD,
    ...(publicKeyPath && { publicKeyPath }),
    ...(publicKey && { publicKey })
  };
}

function createDatabasePool({ publicKeyPath, publicKey, ...config }) {
  const mysql = require("mysql2/promise");
  const pinnedKey = publicKeyPath ? readFileSync(publicKeyPath, "utf8").trim() : publicKey;
  if (pinnedKey !== undefined && (!pinnedKey.startsWith("-----BEGIN PUBLIC KEY-----") ||
      createPublicKey(pinnedKey).asymmetricKeyType !== "rsa")) {
    throw new Error("Provide a trusted MySQL RSA public key in PEM format.");
  }
  return mysql.createPool({
    ...config,
    serverPublicKey: pinnedKey,
    connectionLimit: 5,
    queueLimit: 20,
    connectTimeout: 5000
  });
}

module.exports = { readDatabaseConfig, createDatabasePool };
