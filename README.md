# archetype-kit

**Personality/archetype quizzes with deterministic scoring — and balance checking before you publish.**

[中文文档](./README.zh-CN.md)

Most quiz tools will happily let you ship a quiz where half the results are mathematically unreachable, or where one result swallows 80% of respondents. You find out from the comments. archetype-kit is a zero-dependency JavaScript library that scores quizzes deterministically *and* lets you validate and simulate your quiz before anyone takes it.

- **Deterministic** — same answers in, same result out. No random result assignment, no secret distribution balancing.
- **Balance/reachability checking** — `validateQuiz()` flags structural problems and suspicious design; `simulateQuiz()` runs seeded uniform-random respondents so you can see each result's share and catch unreachable outcomes.
- **Zero dependencies, offline** — one ESM file, Node ≥ 18 and modern browsers. Answers never leave the page.
- **Shareable results** — encode a result into a URL hash with `encodeResult()` / `decodeResult()` (UTF-8 safe, CJK included).

## Install

```sh
npm install github:wkun55825/archetype-kit
```

Or use it straight from a CDN in the browser:

```html
<script type="module">
  import { defineQuiz, scoreQuiz } from "https://cdn.jsdelivr.net/gh/wkun55825/archetype-kit@main/src/index.js";
</script>
```

## Quick start

```js
import { defineQuiz, scoreQuiz, validateQuiz, simulateQuiz } from "archetype-kit";

const quiz = defineQuiz({
  title: "Which night owl are you?",
  dimensions: [
    { id: "spark", label: "Energy" },
    { id: "calm", label: "Calm" },
  ],
  questions: [
    {
      id: "q1",
      text: "It's midnight. You are…",
      options: [
        { id: "a", label: "Starting a group chat", scores: { spark: 3 } },
        { id: "b", label: "Already in pajamas", scores: { calm: 3 } },
      ],
    },
    // …more questions
  ],
  results: [
    { id: "host", title: "The Host", target: { spark: 75, calm: 25 } },
    { id: "hermit", title: "The Hermit", target: { spark: 25, calm: 75 } },
  ],
});

const outcome = scoreQuiz(quiz, { q1: "a" /* … */ });
console.log(outcome.result.title);   // closest result
console.log(outcome.ranking);        // every result, ranked, with match %
console.log(outcome.dimensions);     // normalized 0–100 dimension scores
```

### How scoring works

1. Each option awards points to dimensions (`scores`). Missing dimensions count as 0; negative points are allowed.
2. Dimension totals are normalized to 0–100 using the minimum and maximum raw score reachable on that dimension across all questions.
3. Each result declares a **target vector** in that 0–100 space. Results are ranked by weighted RMS distance to the respondent's vector (dimension `weight`, default 1).
4. Ties break deterministically: lower distance → lower result `priority` (default 0) → lexical result id.

## Check your balance before publishing

This is the part other quiz libraries skip. Run both checks in your build or by hand:

```js
const report = validateQuiz(quizConfig);
// report.errors   — duplicate ids, unknown dimensions, targets outside 0–100, …
// report.warnings — unscored dimensions, results with near-identical targets,
//                   extreme targets few respondents will reach, uneven option counts

const sim = simulateQuiz(quiz, { samples: 10000, seed: 1 });
// sim.distribution — [{ id, count, percent }, …] sorted by count
// sim.unreachable  — result ids zero simulated respondents reached
```

If a result is unreachable or takes 70% of simulated respondents, adjust option scores or target vectors and re-run. The simulation is seeded, so numbers are reproducible in code review and CI.

A complete worked example ships in [`examples/`](./examples): a 6-question Chinese New Year's Eve quiz plus a runnable balance check:

```sh
node examples/balance-check.mjs
# Validation: OK
# Simulation: 10000 uniform-random respondents (seed 1)
#   被窝哲学家 (blanket-philosopher): 3074 (30.74%) …
#   All results are reachable.
```

## API

| Function | Description |
| --- | --- |
| `defineQuiz(config)` | Validate + normalize a config; returns a deeply frozen quiz. Throws with every problem listed. |
| `validateQuiz(configOrQuiz)` | `{ ok, errors, warnings }` without throwing for content problems. |
| `scoreQuiz(quiz, answers)` | `answers` maps questionId → optionId (complete set required). Returns `{ result, ranking, dimensions, answers }`. |
| `simulateQuiz(quiz, { samples, seed })` | Seeded uniform-random simulation. Returns `{ samples, seed, distribution, unreachable }`. |
| `encodeResult(payload)` | JSON payload → URL-hash-safe base64url string (UTF-8/CJK safe, Node + browser). |
| `decodeResult(str)` | Inverse of `encodeResult`. |

TypeScript types are included (`src/index.d.ts`).

## Demo

[`demo/index.html`](./demo/index.html) is a polished standalone demo (the example quiz, one question per screen, result card with dimension bars, copyable share link). ES module imports need HTTP, so serve the repo root first:

```sh
python3 -m http.server 8000
# then open http://localhost:8000/demo/
```

## Design principles

- **Deterministic and explainable.** A creator should be able to answer "why did I get this result?" with arithmetic, not vibes.
- **Balance is part of correctness.** An unreachable result is a bug, and it should be caught before publishing, not by users.
- **Small and offline.** No dependencies, no tracking, no network calls. Embed it anywhere: a landing page, a mini-program webview, a static site.
- **Entertainment scope.** archetype-kit is for personality/archetype quizzes, community engagement, and product experiences. It is not a clinical, hiring, medical, legal, or financial assessment tool, and results should not be presented as such.

## Contributing

Issues and pull requests are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md). Run the tests with:

```sh
npm test
npm run check   # balance-check the example quiz
```

## License

[MIT](./LICENSE)
