# Contributing to archetype-kit

Thanks for your interest! This project is small on purpose: one zero-dependency
ESM module, deterministic behavior, and tests for everything.

## Getting started

```sh
git clone <your-fork-url>
cd archetype-kit
npm test        # node --test, no install step needed (zero dependencies)
npm run check   # balance-check the example quiz
```

Node ≥ 18 is required. There is nothing to `npm install`.

## Ground rules

- **Determinism is a feature.** Scoring must never depend on randomness,
  iteration order of unordered structures, or the environment. If you touch
  scoring or tie-breaking, add a test that pins the exact outcome.
- **Zero dependencies.** The library ships as a single file that works in
  Node and browsers. Please don't add runtime dependencies or build steps.
- **Balance checking stays first-class.** New validation warnings or
  simulation options are very welcome — include a quiz config in the test
  that triggers them.
- **Errors should teach.** When a config is invalid, the error message should
  name the offending id and what to fix.

## Making changes

1. Open an issue first for anything larger than a bug fix, so we can agree on
   the API shape before you write code.
2. Add or update tests in `test/archetype-kit.test.js` (node:test + assert).
3. Update `src/index.d.ts` if the public API changes, and both READMEs if
   behavior changes.
4. Add a `CHANGELOG.md` entry under "Unreleased".
5. Make sure `npm test` and `npm run check` pass.

## Reporting bugs

Please include: the quiz config (or a minimal version of it), the answers
given, what you expected, and what happened. For balance issues, the
`simulateQuiz()` output with its seed is gold.

## Scope

archetype-kit is for entertainment personality/archetype quizzes and similar
product experiences. Features aimed at clinical, hiring, medical, legal, or
financial assessment are out of scope.
