const searchInput = document.getElementById("resource-search");
const categoryFilter = document.getElementById("category-filter");
const cards = document.querySelectorAll(".resource-card");

function filterResources() {
  const searchText = searchInput.value.trim().toLowerCase();
  const selectedCategory = categoryFilter.value;

  for (const card of cards) {
    const name = card.querySelector("h3").textContent.toLowerCase();
    const matchesName = name.includes(searchText);
    const matchesCategory =
      selectedCategory === "" || card.dataset.category === selectedCategory;

    card.hidden = !(matchesName && matchesCategory);
  }
}

searchInput.addEventListener("input", filterResources);
categoryFilter.addEventListener("change", filterResources);