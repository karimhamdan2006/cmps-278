const form = document.getElementById("recommendation-form");
const category = document.getElementById("category");
const building = document.getElementById("building");
const preference = document.getElementById("preference");
const button = form.querySelector("button");
const statusMessage = document.getElementById("recommendation-status");
const results = document.getElementById("recommendation-results");

const categoryNames = {
  "study-area": "Study Area",
  "computer-lab": "Computer Lab",
  printer: "Printer",
  cafeteria: "Cafeteria"
};

async function getJson(url) {
  const response = await fetch(url);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Could not load data.");
  return data;
}

async function loadOptions() {
  try {
    const { conditions, buildings } = await getJson("/api/recommendation-options");
    for (const key of Object.keys(conditions)) category.add(new Option(categoryNames[key], key));
    for (const name of buildings) building.add(new Option(name, name));

    function updatePreferences() {
      preference.replaceChildren(...conditions[category.value].map(value => new Option(value, value)));
    }
    category.addEventListener("change", updatePreferences);
    updatePreferences();
    statusMessage.textContent = "";
    button.disabled = false;
  } catch (error) {
    statusMessage.textContent = error.message;
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  button.disabled = true;
  results.replaceChildren();
  statusMessage.textContent = "Finding matches…";
  const params = new URLSearchParams({
    category: category.value,
    building: building.value,
    preference: preference.value
  });

  try {
    const { recommendations } = await getJson("/api/recommendations?" + params);
    for (const resource of recommendations) {
      const item = document.createElement("li");
      const name = document.createElement("strong");
      name.textContent = resource.name + " (" + resource.building + ")";
      const detail = document.createElement("p");
      detail.textContent = resource.status + " — " + resource.explanation;
      item.append(name, detail);
      results.append(item);
    }
    statusMessage.textContent = recommendations.length ? "" : "No resources match these filters.";
  } catch (error) {
    statusMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

loadOptions();
