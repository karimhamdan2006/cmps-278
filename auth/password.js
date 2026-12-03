const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");

const deriveKey = promisify(scrypt);
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const format = /^scrypt-v1:([0-9a-f]{32}):([0-9a-f]{128})$/;

function validPasswordInput(password) {
  return typeof password === "string" && Buffer.byteLength(password, "utf8") <= 256;
}

async function hashPassword(password) {
  if (!validPasswordInput(password) || !password.length) {
    throw new TypeError("Password must contain 1 to 256 UTF-8 bytes.");
  }
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt, 64, options);
  return `scrypt-v1:${salt.toString("hex")}:${key.toString("hex")}`;
}

async function verifyPassword(password, storedHash) {
  if (!validPasswordInput(password) || !password.length || typeof storedHash !== "string") {
    return false;
  }
  const match = format.exec(storedHash);
  if (!match || match[0] !== storedHash) return false;
  const key = await deriveKey(password, Buffer.from(match[1], "hex"), 64, options);
  return timingSafeEqual(key, Buffer.from(match[2], "hex"));
}

module.exports = { hashPassword, verifyPassword, validPasswordInput };
