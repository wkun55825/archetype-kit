# Changelog

All notable changes to archetype-kit are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-24

### Added

- `defineQuiz()` — validate and normalize a quiz config into a deeply frozen
  quiz, with clear errors for duplicate ids, unknown dimensions, non-finite
  numbers, and out-of-range targets.
- `scoreQuiz()` — deterministic scoring: dimension scores normalized to
  0–100, results ranked by weighted RMS distance to target vectors, ties
  broken by priority then lexical id.
- `validateQuiz()` — non-throwing structural validation plus design warnings
  (unscored dimensions, near-identical result targets, extreme targets,
  uneven option counts).
- `simulateQuiz()` — seeded uniform-random simulation for balance and
  reachability checking before publishing.
- `encodeResult()` / `decodeResult()` — URL-hash-safe base64url encoding of
  JSON payloads, UTF-8/CJK safe in Node and browsers.
- TypeScript type definitions.
- Example quiz 《跨年夜，你是哪种守夜人？》 with a runnable balance check
  (`examples/balance-check.mjs`) and a standalone demo page (`demo/`).
- English and Simplified Chinese READMEs.
