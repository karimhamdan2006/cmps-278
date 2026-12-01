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
const mapButtons = document.querySelectorAll("#campus-map button");

for (const button of mapButtons) {
  button.addEventListener("click", function () {
    selectedBuilding = button.dataset.building;
    filterResources();
  });
}