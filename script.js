const searchInput = document.getElementById("resource-search");
const categoryFilter = document.getElementById("category-filter");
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

const sampleDashboard = {
  activeResources: cards.length,
  activeReports: 4,
  observedResources: 3,
  favorable: 1,
  unfavorable: 2
};

showDashboard(sampleDashboard);