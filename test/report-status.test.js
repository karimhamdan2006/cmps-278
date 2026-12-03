const test = require("node:test");
const assert = require("node:assert/strict");
const { estimateStatus, recommend } = require("../reports/status");

function report(condition, ageMinutes, confirms = 0, disputes = 0) {
  return { condition, ageMinutes, confirms, disputes };
}

test("recent observations outweigh older ones and expire at two hours", () => {
  assert.equal(estimateStatus("study-area", [
    report("Quiet", 5), report("Crowded", 80)
  ]).status, "Quiet");
  assert.equal(estimateStatus("study-area", [report("Quiet", 119.99)]).status, "Quiet");
  assert.equal(estimateStatus("study-area", [report("Quiet", 120)]).status, "Unknown");
  assert.equal(estimateStatus("printer", [report("Quiet", 2)]).status, "Unknown");
});

test("changing a confirm to a dispute can change the estimated condition", () => {
  const working = report("Working", 10);
  assert.equal(estimateStatus("printer", [working, report("Busy", 20, 1)]).status, "Busy");
  assert.equal(estimateStatus("printer", [working, report("Busy", 20, 0, 1)]).status, "Working");
});

test("recommendations rank matching observations ahead of nonmatches and unknowns", () => {
  const resources = ["Unknown room", "Crowded room", "Quiet room"].map((name, id) =>
    ({ name, id, category: "study-area" }));
  const history = new Map([
    [0, [report("Quiet", 121)]],
    [1, [report("Crowded", 5)]],
    [2, [report("Quiet", 5), report("Crowded", 90)]]
  ]);
  const matches = recommend(resources, history, "Quiet");
  assert.deepEqual(matches.map(match => match.id), [2, 1, 0]);
  assert.equal(matches[2].score, 0);
  assert.match(matches[0].explanation, /5 min ago/);
  assert.equal(matches[2].status, "Unknown");
});
