const searchInput = document.getElementById("resource-search");
const cards = document.querySelectorAll(".resource-card");

searchInput.addEventListener("input", function () {
  const searchText = searchInput.value.trim().toLowerCase();

  for (const card of cards) {
    const name = card.querySelector("h3").textContent.toLowerCase();
    card.hidden = !name.includes(searchText);
  }
});