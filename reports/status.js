const conditions = {
  "study-area": ["Quiet", "Moderate", "Crowded"],
  "computer-lab": ["Available", "Limited", "Full"],
  printer: ["Working", "Busy", "Out of Order"],
  cafeteria: ["Short Wait", "Moderate Wait", "Long Wait"]
};

const freshnessMinutes = 120;

function estimateStatus(category, reports) {
  const scores = Object.fromEntries(conditions[category].map(condition => [condition, 0]));
  let newestAge = null;
  let total = 0;

  for (const report of reports) {
    if (report.ageMinutes >= freshnessMinutes || !Object.hasOwn(scores, report.condition)) continue;
    const age = Math.max(0, report.ageMinutes);
    const freshness = 1 - age / freshnessMinutes;
    const trust = Math.max(0.25, 1 + 0.25 * (report.confirms - report.disputes));
    const weight = freshness * trust;
    scores[report.condition] += weight;
    total += weight;
    newestAge = newestAge === null ? age : Math.min(newestAge, age);
  }

  const status = total === 0 ? "Unknown" :
    conditions[category].reduce((best, condition) => scores[condition] > scores[best] ? condition : best);

  return { status, scores, total, newestAge };
}

function recommend(resources, reportsByResource, preference) {
  return resources.map(resource => {
    const estimate = estimateStatus(resource.category, reportsByResource.get(resource.id) ?? []);
    const score = estimate.total ? Math.round(100 * estimate.scores[preference] / estimate.total) : 0;
    const minutes = Math.floor(estimate.newestAge);
    const explanation = estimate.total
      ? `Match score: ${score}%. Based on weighted reports for ${preference}. Latest report: ${minutes} min ago.`
      : "No current reports. Match score is 0%.";
    return { ...resource, status: estimate.status, score, explanation, minutes };
  }).sort((a, b) => b.score - a.score ||
    Number(a.status === "Unknown") - Number(b.status === "Unknown") ||
    a.minutes - b.minutes || a.name.localeCompare(b.name))
    .map(({ minutes, ...result }) => result);
}

module.exports = { conditions, freshnessMinutes, estimateStatus, recommend };
