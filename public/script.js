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
  });

button.addEventListener("click", function () {
  selectedBuilding = button.dataset.building;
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

  let message = "Condition: " + printerCondition.value;
  const comment = printerComment.value.trim();

  if (comment !== "") {
    message += " — " + comment;
  }

  reportPreview.textContent = message;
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