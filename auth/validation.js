const { validPasswordInput } = require("./password");

const categories = ["study-area", "computer-lab", "printer", "cafeteria"];
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const resourceLimits = { name: 120, building: 120, description: 1000, features: 1000 };

function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validateCredentials(input, registration = false) {
  if (!object(input)) return { error: "Send an object containing your credentials." };
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const { password } = input;
  if (email.length > 254 || !emailPattern.test(email)) return { error: "Enter a valid email address." };
  const minimum = registration ? 12 : 1;
  if (!validPasswordInput(password) || Array.from(password).length < minimum) {
    return { error: `Password must contain at least ${minimum} character(s) and at most 256 UTF-8 bytes.` };
  }
  if (!registration) return { value: { email, password } };

  const name = typeof input.name === "string" ? input.name.trim() : "";
  if (!name || name.length > 100) return { error: "Enter a name of up to 100 characters." };
  return { value: { name, email, password } };
}

function validateId(input) {
  if (typeof input !== "string" || !/^[1-9][0-9]*$/.test(input)) return null;
  const id = Number(input);
  return Number.isSafeInteger(id) ? id : null;
}

function validateResource(input, partial = false) {
  if (!object(input)) return { error: "Send a resource object." };
  const value = {};

  for (const [field, limit] of Object.entries(resourceLimits)) {
    const required = ["name", "building", "description"].includes(field);
    if (!Object.hasOwn(input, field) && (partial || !required)) continue;
    const text = typeof input[field] === "string" ? input[field].trim() : null;
    if (text === null || (required && !text) || text.length > limit) {
      return { error: `Enter a valid ${field} of up to ${limit} characters.` };
    }
    value[field] = text;
  }
  if (!partial || Object.hasOwn(input, "category")) {
    if (!categories.includes(input.category)) return { error: "Choose a valid category." };
    value.category = input.category;
  }
  if (Object.hasOwn(input, "active")) {
    if (typeof input.active !== "boolean") return { error: "Active must be true or false." };
    value.active = input.active;
  }
  if (!partial) value.active ??= true;
  if (!Object.keys(value).length) return { error: "Provide at least one editable field." };
  return { value };
}

function validateModeration(input) {
  if (!object(input) || !["hide", "restore"].includes(input.action)) {
    return { error: "Choose hide or restore." };
  }
  return { value: { action: input.action } };
}

module.exports = { validateCredentials, validateResource, validateId, validateModeration };
