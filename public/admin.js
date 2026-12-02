import { bindAction, writeJson } from "./session-client.js";

const resources = "/api/admin/resources";
const reports = "/api/admin/reports";
const actions = {
  create: (fields) => writeJson(resources, "POST", fields),
  edit: ({ id, ...fields }) => {
    const changes = Object.fromEntries(Object.entries(fields).filter(([, value]) => value.trim()));
    if (!Object.keys(changes).length) throw new Error("Enter at least one resource change.");
    return writeJson(`${resources}/${encodeURIComponent(id)}`, "PATCH", changes);
  },
  deactivate: ({ id }) => writeJson(`${resources}/${encodeURIComponent(id)}`, "PATCH", { active: false }),
  moderate: ({ id, action }) => writeJson(`${reports}/${encodeURIComponent(id)}`, "PATCH", { action })
};

for (const form of document.querySelectorAll("form[data-action]")) {
  const status = form.querySelector("[role='status']");
  form.addEventListener("submit", bindAction(form.querySelector("button"), status, async () => {
    await actions[form.dataset.action](Object.fromEntries(new FormData(form)));
    status.textContent = "Changes saved.";
    form.reset();
  }));
}

const signOut = document.querySelector("#sign-out");
signOut.addEventListener("click", bindAction(signOut, document.querySelector("#session-status"), async () => {
  await writeJson("/api/auth/logout", "POST", {});
  window.location.assign("/signin");
}));
