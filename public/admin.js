import { bindAction, writeJson } from "./session-client.js";

const resources = "/api/admin/resources";
const reports = "/api/admin/reports";
const recordStatus = document.querySelector("#record-status");
const reportSelect = document.querySelector('[data-action="moderate"] select[name="id"]');
const reportPreview = document.querySelector("#report-preview");
let reportsById = new Map();

function showReport() {
  const report = reportsById.get(reportSelect.value);
  reportPreview.textContent = report
    ? new Date(report.createdAt).toLocaleString() + " · " + (report.comment || "No comment")
    : "";
}

reportSelect.addEventListener("change", showReport);

async function readRecords(url) {
  const response = await fetch(url, { cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Could not load records.");
  return data;
}

function setOptions(select, records, label, placeholder) {
  const selected = select.value;
  select.replaceChildren(new Option(placeholder, ""),
    ...records.map(record => new Option(label(record), record.id)));
  select.value = Array.from(select.options).some(option => option.value === selected) ? selected : "";
}

async function loadRecords() {
  try {
    const [directory, history] = await Promise.all([readRecords(resources), readRecords(reports)]);
    for (const action of ["edit", "deactivate"]) {
      const select = document.querySelector(`[data-action="${action}"] select[name="id"]`);
      const records = action === "deactivate" ? directory.resources.filter(record => record.active) : directory.resources;
      setOptions(select, records, record =>
        `#${record.id} · ${record.name} (${record.building})${record.active ? "" : " · Inactive"}`,
        records.length ? "Choose a resource" : "No resources available");
    }
    reportsById = new Map(history.reports.map(report => [String(report.id), report]));
    setOptions(reportSelect, history.reports, report =>
      `#${report.id} · ${report.resource} · ${report.condition}${report.hidden ? " · Hidden" : ""}`,
      history.reports.length ? "Choose a report" : "No reports available");
    showReport();
    recordStatus.textContent = "";
  } catch (error) {
    recordStatus.textContent = error.message;
  }
}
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
    await loadRecords();
  }));
}

const signOut = document.querySelector("#sign-out");
signOut.addEventListener("click", bindAction(signOut, document.querySelector("#session-status"), async () => {
  await writeJson("/api/auth/logout", "POST", {});
  window.location.assign("/signin");
}));

loadRecords();
