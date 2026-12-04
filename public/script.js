import { bindAction, loadSession, writeJson } from "./session-client.js";

const signOut = document.getElementById("nav-signout");
const accountStatus = document.getElementById("account-status");
signOut.addEventListener("click", bindAction(signOut, accountStatus, async () => {
  accountStatus.hidden = false;
  await writeJson("/api/auth/logout", "POST", {});
  window.location.reload();
}));

loadSession().then(({ user }) => {
  document.getElementById("nav-signin").hidden = Boolean(user);
  document.getElementById("nav-register").hidden = Boolean(user);
  document.getElementById("nav-admin").hidden = user?.role !== "admin";
  signOut.hidden = !user;
}).catch(error => {
  accountStatus.hidden = false;
  accountStatus.textContent = error.message;
});

const searchInput = document.getElementById("resource-search");
const categoryFilter = document.getElementById("category-filter");
const resourceList = document.querySelector(".resource-list");
const template = document.getElementById("resource-template");
const directoryStatus = document.getElementById("directory-status");
const buildingStatus = document.getElementById("building-status");
const noResults = document.getElementById("no-results");
const map = document.getElementById("campus-map");
const mapBuildings = map.querySelector(".map-buildings");
const dashboardStatus = document.getElementById("dashboard-status");

const categoryLabels = {
  "study-area": "Study Area",
  "computer-lab": "Computer Lab",
  printer: "Printer",
  cafeteria: "Cafeteria"
};

let selectedBuilding = "";
let dashboardRequest = 0;

async function readJson(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error?.message || "Request failed (" + response.status + ").");
  }
  return response.json();
}

function filterResources() {
  const searchText = searchInput.value.trim().toLowerCase();
  const category = categoryFilter.value;
  let matches = 0;

  for (const card of resourceList.children) {
    const name = card.querySelector("h3").textContent.toLowerCase();
    const matchesName = name.includes(searchText);
    const matchesCategory = category === "" || card.dataset.category === category;
    const matchesBuilding = selectedBuilding === "" || card.dataset.building === selectedBuilding;
    card.hidden = !(matchesName && matchesCategory && matchesBuilding);
    if (!card.hidden) matches++;
  }

  noResults.hidden = resourceList.children.length === 0 || matches > 0;
}

searchInput.addEventListener("input", filterResources);
categoryFilter.addEventListener("change", filterResources);

map.addEventListener("click", function (event) {
  const button = event.target.closest("button[data-building]");
  if (!button) return;

  selectedBuilding = button.dataset.building;
  buildingStatus.textContent = selectedBuilding ? "Showing: " + button.textContent : "Showing all buildings";
  filterResources();
  window.location.hash = "directory";
});

function updateMap(resources) {
  const buildings = [...new Set(resources.map(resource => resource.building))].sort();
  const buttons = buildings.map(building => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.building = building;
    button.textContent = building;
    return button;
  });
  mapBuildings.replaceChildren(...buttons);
  if (!buildings.includes(selectedBuilding)) {
    selectedBuilding = "";
    buildingStatus.textContent = "Showing all buildings";
  }
}

function fillReports(list, reports, user, saveVote, emptyMessage) {
  list.replaceChildren();
  if (reports.length === 0) {
    const item = document.createElement("li");
    item.textContent = emptyMessage;
    list.append(item);
  }

  for (const report of reports) {
    const item = document.createElement("li");
    const condition = document.createElement("strong");
    condition.textContent = report.condition;
    const time = document.createElement("time");
    time.dateTime = report.createdAt;
    time.textContent = new Date(report.createdAt).toLocaleString();
    const state = report.active ? "Active" : report.expired ? "Expired" : "Inactive";
    item.append(condition, " · ", time, " · " + state);

    if (report.comment) {
      const comment = document.createElement("p");
      comment.textContent = report.comment;
      item.append(comment);
    }

    const totals = document.createElement("p");
    totals.textContent = "Confirms: " + report.confirms + " · Disputes: " + report.disputes;
    item.append(totals);

    if (saveVote && user && report.userId !== user.id) {
      const actions = document.createElement("div");
      actions.className = "report-votes";
      for (const vote of ["confirm", "dispute"]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = vote === "confirm" ? "Confirm" : "Dispute";
        button.setAttribute("aria-pressed", String(report.myVote === vote));
        button.addEventListener("click", () => saveVote(report.id, vote));
        actions.append(button);
      }
      item.append(actions);
    }

    list.append(item);
  }
}

function createResourceCard(resource) {
  const card = template.content.firstElementChild.cloneNode(true);
  card.dataset.category = resource.category;
  card.dataset.building = resource.building;
  card.dataset.resourceId = resource.id;
  card.querySelector("h3").textContent = resource.name;
  card.querySelector(".resource-location").textContent =
    categoryLabels[resource.category] + " · " + resource.building;
  card.querySelector(".resource-description").textContent = resource.description;
  const features = card.querySelector(".resource-features");
  features.hidden = !resource.features;
  features.textContent = "Features: " + resource.features;

  const badge = card.querySelector(".resource-status");
  const details = card.querySelector("details");
  const estimate = card.querySelector(".estimated-status");
  const message = card.querySelector(".detail-status");
  const layout = card.querySelector(".resource-detail-layout");
  const recent = card.querySelector(".recent-reports");
  const history = card.querySelector(".report-history");
  const access = card.querySelector(".report-access");
  const form = card.querySelector("form");
  const condition = form.elements.condition;
  const comment = form.elements.comment;
  const reportsUrl = "/api/resources/" + resource.id + "/reports";
  let busy = false;
  badge.textContent = "Status: " + resource.status;

  async function refreshDetails() {
    const [data, session] = await Promise.all([
      readJson(reportsUrl),
      loadSession().catch(() => null)
    ]);

    badge.textContent = "Status: " + data.status;
    estimate.textContent = "Estimated status: " + data.status;
    const selected = condition.value;
    condition.replaceChildren(new Option("Choose a condition", ""),
      ...data.conditions.map(choice => new Option(choice, choice)));
    if (data.conditions.includes(selected)) condition.value = selected;

    const user = session?.user;
    access.replaceChildren();
    form.hidden = !user;
    if (!session) {
      access.textContent = "Could not check your sign-in status. Close and reopen the details to try again.";
    } else if (!user) {
      const link = document.createElement("a");
      link.href = "/signin";
      link.textContent = "Sign in";
      access.append(link, " to submit a report or vote.");
    }

    fillReports(recent, data.reports.filter(report => report.active), user,
      (id, vote) => save("/api/reports/" + id + "/vote", "PUT", { vote }, "Vote saved."),
      "No active reports.");
    fillReports(history, data.reports, user, null, "No report history.");
    layout.hidden = false;
  }

  async function save(url, method, body, success) {
    if (busy) return;
    busy = true;
    const controls = layout.querySelectorAll("button, select, textarea");
    for (const control of controls) control.disabled = true;
    message.textContent = "Saving…";
    try {
      await writeJson(url, method, body);
      if (method === "POST") form.reset();
      const [detailsResult, chartUpdated] = await Promise.all([
        refreshDetails().then(() => true, () => false),
        loadDashboard()
      ]);
      message.textContent = detailsResult && chartUpdated ? success :
        success + " Some data could not be refreshed. Reload to try again.";
    } catch (error) {
      message.textContent = error.message;
      const session = await loadSession().catch(() => null);
      if (session && !session.user) {
        try {
          await refreshDetails();
        } catch {
          message.textContent += " Close and reopen the details to try again.";
        }
      }
    } finally {
      for (const control of controls) control.disabled = false;
      busy = false;
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    save(reportsUrl, "POST", { condition: condition.value, comment: comment.value.trim() }, "Report submitted.");
  });

  details.addEventListener("toggle", async function () {
    if (!details.open || busy) return;
    busy = true;
    layout.hidden = true;
    message.textContent = "Loading reports…";
    try {
      await refreshDetails();
      message.textContent = "";
    } catch (error) {
      message.textContent = "Could not load reports. " + error.message;
    } finally {
      busy = false;
    }
  });

  return card;
}

async function loadDirectory() {
  try {
    const { resources } = await readJson("/api/resources");
    resourceList.replaceChildren(...resources.map(createResourceCard));
    updateMap(resources);
    filterResources();
    directoryStatus.textContent = resources.length ? "" : "No active resources in the directory.";
  } catch (error) {
    directoryStatus.textContent = "Could not load resources. " + error.message;
  }
}

async function loadDashboard() {
  const request = ++dashboardRequest;
  dashboardStatus.textContent = "Loading dashboard…";
  try {
    const data = await readJson("/api/dashboard");
    if (request !== dashboardRequest) return true;

    document.getElementById("resource-count").textContent = data.activeResources;
    document.getElementById("active-report-count").textContent = data.activeReports;
    document.getElementById("recent-resource-count").textContent = data.observedResources;

    for (const kind of ["favorable", "unfavorable"]) {
      const bar = document.getElementById(kind + "-bar");
      bar.max = Math.max(data.activeResources, 1);
      bar.value = data[kind];
      document.getElementById(kind + "-count").textContent = data[kind];
    }

    dashboardStatus.textContent = "";
    return true;
  } catch (error) {
    if (request === dashboardRequest) {
      dashboardStatus.textContent = "Could not load dashboard data. " + error.message;
    }
    return false;
  }
}

loadDirectory();
loadDashboard();
