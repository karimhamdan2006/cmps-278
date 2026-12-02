const searchInput = document.getElementById("resource-search");
const categoryFilter = document.getElementById("category-filter");
const extraResources = [
  ["Library Group Room", "Study Area", "study-area", "Library", "library",
    "A group study room with 8 seats and a whiteboard."],
  ["Library Reading Area", "Study Area", "study-area", "Library", "library",
    "An open reading area with 20 seats."],
  ["Library Computer Corner", "Computer Lab", "computer-lab", "Library", "library",
    "A drop-in workspace with 10 computers."],
  ["Library Café", "Cafeteria", "cafeteria", "Library", "library",
    "A café serving coffee and snacks with 18 seats."],
  ["Science Project Room", "Study Area", "study-area", "Science Hall", "science-hall",
    "A shared workspace with 12 seats and power outlets."],
  ["Science Teaching Lab", "Computer Lab", "computer-lab", "Science Hall", "science-hall",
    "A teaching lab with 24 computers."],
  ["Science Print Station", "Printer", "printer", "Science Hall", "science-hall",
    "A self-service printer with color and double-sided printing."],
  ["Science Cafeteria", "Cafeteria", "cafeteria", "Science Hall", "science-hall",
    "A lunch counter with 40 seats."],
  ["Science Snack Counter", "Cafeteria", "cafeteria", "Science Hall", "science-hall",
    "A grab-and-go counter with sandwiches and drinks."]
];

const resourceList = document.querySelector(".resource-list");

for (const resource of extraResources) {
  const [name, category, categoryId, building, buildingId, description] = resource;

  const card = document.createElement("article");
  card.className = "resource-card";
  card.dataset.category = categoryId;
  card.dataset.building = buildingId;

  const heading = document.createElement("h3");
  heading.textContent = name;

  const location = document.createElement("p");
  location.textContent = category + " · " + building;

  const details = document.createElement("details");

  const summary = document.createElement("summary");
  summary.textContent = "View details";

  const descriptionText = document.createElement("p");
  descriptionText.textContent = description;

  const status = document.createElement("p");
  status.textContent = "Estimated status: Unknown";

  details.append(summary, descriptionText, status);
  card.append(heading, location, details);
  resourceList.append(card);
}
const cards = document.querySelectorAll(".resource-card");
for (const card of cards) {
  const title = card.querySelector("h3");
  const cardHeading = document.createElement("div");
  cardHeading.className = "resource-heading";

  const statusLabel = document.createElement("span");
  statusLabel.className = "resource-status";
  statusLabel.textContent = "Status: Unknown";

  title.before(cardHeading);
  cardHeading.append(title, statusLabel);
}
function showReportPreview(preview, prefix, condition, comment) {
  let message = prefix + condition;
  const commentText = comment.trim();

  if (commentText !== "") {
    message += " — " + commentText;
  }

  preview.textContent = message;
}
const reportConditions = {
  "study-area": ["Quiet", "Moderate", "Crowded"],
  "computer-lab": ["Available", "Limited", "Full"],
  "printer": ["Working", "Busy", "Out of Order"],
  "cafeteria": ["Short Wait", "Moderate Wait", "Long Wait"]
};

for (const card of cards) {
  // The Library Print Station already has its own report form.
  if (card.querySelector("#printer-report-form")) {
    continue;
  }

  const resourceName = card.querySelector("h3").textContent;
  let details = card.querySelector("details");

  if (!details) {
    details = document.createElement("details");

    const summary = document.createElement("summary");
    summary.textContent = "View details";

    const status = document.createElement("p");
    status.textContent = "Estimated status: Unknown";

    details.append(summary, status);
    card.append(details);
  }

  const recentHeading = document.createElement("h4");
  recentHeading.textContent = "Recent reports";

  const recentMessage = document.createElement("p");
  recentMessage.textContent = "No recent reports in this preview.";

  const historyHeading = document.createElement("h4");
  historyHeading.textContent = "Report history";

  const historyMessage = document.createElement("p");
  historyMessage.textContent = "No report history in this preview.";

  details.append(recentHeading, recentMessage, historyHeading, historyMessage);

  const form = document.createElement("form");
  form.className = "resource-report-form";

  const heading = document.createElement("h4");
  heading.textContent = "Report a condition for " + resourceName;

  const conditionLabel = document.createElement("label");
  conditionLabel.textContent = "Condition";

  const condition = document.createElement("select");
  condition.required = true;
  condition.append(new Option("Choose a condition", ""));

  for (const choice of reportConditions[card.dataset.category]) {
    condition.append(new Option(choice, choice));
  }

  conditionLabel.append(condition);

  const commentLabel = document.createElement("label");
  commentLabel.textContent = "Comment (optional)";

  const comment = document.createElement("textarea");
  comment.rows = 3;
  commentLabel.append(comment);

  const button = document.createElement("button");
  button.type = "submit";
  button.textContent = "Preview report";

  const preview = document.createElement("p");
  preview.setAttribute("role", "status");

 form.addEventListener("submit", function (event) {
  event.preventDefault();
  showReportPreview(preview, "Preview only: ", condition.value, comment.value);
});

  form.append(heading, conditionLabel, commentLabel, button, preview);
  details.append(form);
}
const noResults = document.getElementById("no-results");

let selectedBuilding = "";

function filterResources() {
  const searchText = searchInput.value.trim().toLowerCase();
  const selectedCategory = categoryFilter.value;
  let matchCount = 0;

  for (const card of cards) {
    const name = card.querySelector("h3").textContent.toLowerCase();
    const matchesName = name.includes(searchText);
    const matchesCategory =
      selectedCategory === "" || card.dataset.category === selectedCategory;
    const matchesBuilding =
      selectedBuilding === "" || card.dataset.building === selectedBuilding;

    card.hidden = !(matchesName && matchesCategory && matchesBuilding);

    if (!card.hidden) {
      matchCount++;
    }
  }

  noResults.hidden = matchCount > 0;
}

searchInput.addEventListener("input", filterResources);
categoryFilter.addEventListener("change", filterResources);
const buildingStatus = document.getElementById("building-status");
const mapButtons = document.querySelectorAll("#campus-map button");

for (const button of mapButtons) {
  button.addEventListener("click", function () {
    selectedBuilding = button.dataset.building;

    if (selectedBuilding === "") {
      buildingStatus.textContent = "Showing all buildings";
    } else {
      buildingStatus.textContent = "Showing: " + button.textContent;
    }

    filterResources();
    window.location.hash = "directory";
  });
}
const printerForm = document.getElementById("printer-report-form");
const printerCondition = document.getElementById("printer-condition");
const printerComment = document.getElementById("printer-comment");
const reportPreview = document.getElementById("printer-report-preview");

printerForm.addEventListener("submit", function (event) {
  event.preventDefault();
  showReportPreview(
    reportPreview,
    "Condition: ",
    printerCondition.value,
    printerComment.value
  );
});

const resourceCount = document.getElementById("resource-count");
resourceCount.textContent = cards.length;

function updateConditionChart(total, favorable, unfavorable) {
  const favorableBar = document.getElementById("favorable-bar");
  const unfavorableBar = document.getElementById("unfavorable-bar");

  const maximum = Math.max(total, 1);
  favorableBar.max = maximum;
  unfavorableBar.max = maximum;

  favorableBar.value = favorable;
  unfavorableBar.value = unfavorable;

  document.getElementById("favorable-count").textContent = favorable;
  document.getElementById("unfavorable-count").textContent = unfavorable;
}

function showDashboard(data) {
  resourceCount.textContent = data.activeResources;
  document.getElementById("active-report-count").textContent = data.activeReports;
  document.getElementById("recent-resource-count").textContent = data.observedResources;

  updateConditionChart(data.activeResources, data.favorable, data.unfavorable);
}

async function loadDashboard() {
  const status = document.getElementById("dashboard-status");
  status.textContent = "Loading dashboard…";

  try {
    const response = await fetch("dashboard-sample.json");

    if (!response.ok) {
      throw new Error("Could not load dashboard data.");
    }

    const data = await response.json();
    showDashboard(data);
    status.textContent = "Showing sample dashboard data.";
  } catch (error) {
    status.textContent = "Could not load dashboard data. Try refreshing.";
  }
}

loadDashboard();

const voteButtons = document.querySelectorAll("#sample-vote button");
const voteCount = document.getElementById("sample-vote-count");

for (const button of voteButtons) {
  button.addEventListener("click", function () {
    for (const option of voteButtons) {
      option.setAttribute("aria-pressed", String(option === button));
    }

    if (button.dataset.vote === "confirm") {
      voteCount.textContent = "1 confirm · 0 disputes";
    } else {
      voteCount.textContent = "0 confirms · 1 dispute";
    }
  });
}