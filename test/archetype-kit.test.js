import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  defineQuiz,
  validateQuiz,
  scoreQuiz,
  simulateQuiz,
  encodeResult,
  decodeResult,
} from "../src/index.js";

const baseConfig = () => ({
  id: "demo",
  title: "Demo",
  dimensions: [
    { id: "bold", label: "Bold" },
    { id: "calm", label: "Calm" },
  ],
  questions: [
    {
      id: "q1",
      text: "Pick one",
      options: [
        { id: "a", label: "Leap", scores: { bold: 2 } },
        { id: "b", label: "Wait", scores: { calm: 2 } },
      ],
    },
    {
      id: "q2",
      text: "Pick another",
      options: [
        { id: "a", label: "Charge", scores: { bold: 2, calm: -1 } },
        { id: "b", label: "Breathe", scores: { calm: 2, bold: -1 } },
      ],
    },
  ],
  results: [
    { id: "hero", title: "Hero", target: { bold: 90, calm: 20 } },
    { id: "sage", title: "Sage", target: { bold: 20, calm: 90 } },
  ],
});

test("defineQuiz normalizes defaults and freezes the quiz", () => {
  const quiz = defineQuiz(baseConfig());
  assert.equal(quiz.dimensions[0].weight, 1);
  assert.equal(quiz.results[0].priority, 0);
  assert.ok(Object.isFrozen(quiz));
  assert.ok(Object.isFrozen(quiz.questions[0].options[0].scores));
});

test("scoreQuiz picks the closest result with a full ranking", () => {
  const quiz = defineQuiz(baseConfig());
  const outcome = scoreQuiz(quiz, { q1: "a", q2: "a" });
  assert.equal(outcome.result.id, "hero");
  assert.equal(outcome.ranking.length, 2);
  assert.equal(outcome.ranking[0].id, "hero");
  assert.ok(outcome.ranking[0].distance < outcome.ranking[1].distance);
  assert.ok(outcome.ranking[0].match >= 0 && outcome.ranking[0].match <= 100);
});

test("dimension scores normalize to 0 and 100 at the extremes", () => {
  const quiz = defineQuiz(baseConfig());
  const maxBold = scoreQuiz(quiz, { q1: "a", q2: "a" });
  assert.equal(maxBold.dimensions.bold, 100);
  assert.equal(maxBold.dimensions.calm, 0);
  const maxCalm = scoreQuiz(quiz, { q1: "b", q2: "b" });
  assert.equal(maxCalm.dimensions.calm, 100);
  assert.equal(maxCalm.dimensions.bold, 0);
  assert.equal(maxCalm.result.id, "sage");
});

test("scoring is deterministic for identical answers", () => {
  const quiz = defineQuiz(baseConfig());
  const first = scoreQuiz(quiz, { q1: "a", q2: "b" });
  const second = scoreQuiz(quiz, { q1: "a", q2: "b" });
  assert.deepEqual(first.ranking, second.ranking);
  assert.deepEqual(first.dimensions, second.dimensions);
});

test("ties break by priority, then lexical id", () => {
  const config = baseConfig();
  config.results = [
    { id: "zeta", target: { bold: 50, calm: 50 }, priority: 1 },
    { id: "alpha", target: { bold: 50, calm: 50 }, priority: 1 },
    { id: "mid", target: { bold: 50, calm: 50 }, priority: 0 },
  ];
  const outcome = scoreQuiz(defineQuiz(config), { q1: "a", q2: "b" });
  assert.deepEqual(
    outcome.ranking.map((r) => r.id),
    ["mid", "alpha", "zeta"]
  );
});

test("dimension weights influence the ranking", () => {
  const config = baseConfig();
  config.dimensions = [
    { id: "bold", weight: 10 },
    { id: "calm", weight: 1 },
  ];
  config.results = [
    { id: "bold-match", target: { bold: 100, calm: 100 } },
    { id: "calm-match", target: { bold: 0, calm: 0 } },
  ];
  // bold=100, calm=0: unweighted distance ties; bold weight decides.
  const outcome = scoreQuiz(defineQuiz(config), { q1: "a", q2: "a" });
  assert.equal(outcome.result.id, "bold-match");
});

test("scoreQuiz rejects incomplete and unknown answers", () => {
  const quiz = defineQuiz(baseConfig());
  assert.throws(() => scoreQuiz(quiz, { q1: "a" }), /missing answer/);
  assert.throws(() => scoreQuiz(quiz, { q1: "a", q2: "nope" }), /unknown option/);
  assert.throws(
    () => scoreQuiz(quiz, { q1: "a", q2: "a", ghost: "a" }),
    /unknown question/
  );
});

test("defineQuiz throws clear errors for structural problems", () => {
  const dup = baseConfig();
  dup.questions.push(structuredClone(dup.questions[0]));
  assert.throws(() => defineQuiz(dup), /duplicate question id/);

  const unknownDim = baseConfig();
  unknownDim.questions[0].options[0].scores = { mystery: 1 };
  assert.throws(() => defineQuiz(unknownDim), /unknown dimension "mystery"/);

  const badTarget = baseConfig();
  badTarget.results[0].target.bold = 140;
  assert.throws(() => defineQuiz(badTarget), /between 0 and 100/);

  const nonFinite = baseConfig();
  nonFinite.questions[0].options[0].scores.bold = Number.NaN;
  assert.throws(() => defineQuiz(nonFinite), /finite number/);

  assert.throws(() => defineQuiz({}), /at least one dimension/);
  assert.throws(() => defineQuiz(null), /must be an object/);
});

test("validateQuiz reports errors without throwing", () => {
  const config = baseConfig();
  config.results[1].id = "hero";
  config.results[0].target = { bold: 90, nope: 10 };
  const report = validateQuiz(config);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((e) => e.includes('duplicate result id')));
  assert.ok(report.errors.some((e) => e.includes('unknown dimension "nope"')));
  assert.equal(validateQuiz(null).ok, false);
});

test("validateQuiz warns about close results and unscored dimensions", () => {
  const config = baseConfig();
  config.dimensions.push({ id: "unused" });
  config.results = [
    { id: "one", target: { bold: 50, calm: 50, unused: 50 } },
    { id: "two", target: { bold: 53, calm: 52, unused: 50 } },
  ];
  const report = validateQuiz(config);
  assert.equal(report.ok, true);
  assert.ok(report.warnings.some((w) => w.includes("very close targets")));
  assert.ok(report.warnings.some((w) => w.includes('"unused" is never scored')));
});

test("simulateQuiz is deterministic per seed and sums to samples", () => {
  const quiz = defineQuiz(baseConfig());
  const a = simulateQuiz(quiz, { samples: 2000, seed: 7 });
  const b = simulateQuiz(quiz, { samples: 2000, seed: 7 });
  assert.deepEqual(a.distribution, b.distribution);
  const total = a.distribution.reduce((sum, d) => sum + d.count, 0);
  assert.equal(total, 2000);
  assert.deepEqual(a.unreachable, []);
});

test("simulateQuiz flags unreachable results", () => {
  const config = baseConfig();
  config.results.push({ id: "impossible", target: { bold: 100, calm: 100 } });
  // bold=100 and calm=100 can never happen together in this quiz, and the
  // corner target loses to hero/sage everywhere; verify with a big sample.
  const outcome = simulateQuiz(defineQuiz(config), { samples: 10000, seed: 3 });
  assert.ok(outcome.unreachable.includes("impossible"));
});

test("encodeResult/decodeResult roundtrip, including Chinese text", () => {
  const payload = { result: "被窝哲学家", match: 88, dimensions: { calm: 72.5 } };
  const encoded = encodeResult(payload);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/); // URL-hash safe
  assert.deepEqual(decodeResult(encoded), payload);
  assert.throws(() => decodeResult(""), /non-empty/);
});

test("example quiz validates clean and every result is reachable", () => {
  const config = JSON.parse(
    readFileSync(new URL("../examples/new-year-watchkeeper.json", import.meta.url), "utf8")
  );
  const report = validateQuiz(config);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.warnings, []);
  const outcome = simulateQuiz(defineQuiz(config), { samples: 10000, seed: 1 });
  assert.deepEqual(outcome.unreachable, []);
  for (const entry of outcome.distribution) {
    assert.ok(entry.percent >= 10, `${entry.id} only ${entry.percent}%`);
  }
});
