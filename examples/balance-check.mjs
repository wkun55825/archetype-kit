/**
 * Balance-check the example quiz before publishing:
 *   node examples/balance-check.mjs
 * Prints validation issues and the simulated result distribution.
 */
import { readFileSync } from "node:fs";
import { defineQuiz, validateQuiz, simulateQuiz } from "../src/index.js";

const config = JSON.parse(
  readFileSync(new URL("./new-year-watchkeeper.json", import.meta.url), "utf8")
);

const report = validateQuiz(config);
console.log(`Quiz: ${config.title}`);
console.log(`Validation: ${report.ok ? "OK" : "FAILED"}`);
for (const error of report.errors) console.log(`  error:   ${error}`);
for (const warning of report.warnings) console.log(`  warning: ${warning}`);

if (!report.ok) process.exit(1);

const quiz = defineQuiz(config);
const titleOf = (id) => quiz.results.find((r) => r.id === id)?.title ?? id;

for (const seed of [1, 42]) {
  const { samples, distribution, unreachable } = simulateQuiz(quiz, {
    samples: 10000,
    seed,
  });
  console.log(`\nSimulation: ${samples} uniform-random respondents (seed ${seed})`);
  for (const entry of distribution) {
    const bar = "#".repeat(Math.round(entry.percent));
    console.log(
      `  ${titleOf(entry.id)} (${entry.id}): ${entry.count} (${entry.percent}%) ${bar}`
    );
  }
  console.log(
    unreachable.length === 0
      ? "  All results are reachable."
      : `  UNREACHABLE results: ${unreachable.join(", ")}`
  );
  if (unreachable.length > 0) process.exitCode = 1;
}
