/**
 * archetype-kit — deterministic personality/archetype quizzes.
 *
 * Zero dependencies. Works in Node >= 18 and modern browsers.
 * Same answers in, same result out. No randomness in scoring,
 * no tracking, no network.
 */

const definedQuizzes = new WeakSet();

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isFiniteNumber = (value) =>
  typeof value === "number" && Number.isFinite(value);

function deepFreeze(value) {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    Object.freeze(value);
  }
  return value;
}

function collectIssues(config) {
  const errors = [];
  const warnings = [];

  if (!isPlainObject(config)) {
    return { errors: ["quiz config must be an object"], warnings };
  }

  const { dimensions, questions, results } = config;

  // --- dimensions -------------------------------------------------------
  const dimensionIds = new Set();
  if (!Array.isArray(dimensions) || dimensions.length === 0) {
    errors.push("quiz must define at least one dimension");
  } else {
    for (const [i, dim] of dimensions.entries()) {
      if (!isPlainObject(dim) || typeof dim.id !== "string" || dim.id === "") {
        errors.push(`dimensions[${i}] must have a non-empty string id`);
        continue;
      }
      if (dimensionIds.has(dim.id)) {
        errors.push(`duplicate dimension id: "${dim.id}"`);
      }
      dimensionIds.add(dim.id);
      if (dim.weight !== undefined && (!isFiniteNumber(dim.weight) || dim.weight <= 0)) {
        errors.push(`dimension "${dim.id}" weight must be a finite number > 0`);
      }
    }
  }

  // --- questions --------------------------------------------------------
  const questionIds = new Set();
  const scoredInQuestions = new Map(); // dimensionId -> Set<questionId>
  const optionCounts = [];
  if (!Array.isArray(questions) || questions.length === 0) {
    errors.push("quiz must define at least one question");
  } else {
    for (const [i, question] of questions.entries()) {
      if (!isPlainObject(question) || typeof question.id !== "string" || question.id === "") {
        errors.push(`questions[${i}] must have a non-empty string id`);
        continue;
      }
      if (questionIds.has(question.id)) {
        errors.push(`duplicate question id: "${question.id}"`);
      }
      questionIds.add(question.id);

      if (!Array.isArray(question.options) || question.options.length < 2) {
        errors.push(`question "${question.id}" must have at least two options`);
        continue;
      }
      optionCounts.push(question.options.length);

      const optionIds = new Set();
      for (const [j, option] of question.options.entries()) {
        if (!isPlainObject(option) || typeof option.id !== "string" || option.id === "") {
          errors.push(`question "${question.id}" options[${j}] must have a non-empty string id`);
          continue;
        }
        if (optionIds.has(option.id)) {
          errors.push(`duplicate option id "${option.id}" in question "${question.id}"`);
        }
        optionIds.add(option.id);

        if (option.scores !== undefined && !isPlainObject(option.scores)) {
          errors.push(`option "${option.id}" in question "${question.id}": scores must be an object`);
          continue;
        }
        for (const [dimId, value] of Object.entries(option.scores ?? {})) {
          if (dimensionIds.size > 0 && !dimensionIds.has(dimId)) {
            errors.push(
              `option "${option.id}" in question "${question.id}" scores unknown dimension "${dimId}"`
            );
          }
          if (!isFiniteNumber(value)) {
            errors.push(
              `option "${option.id}" in question "${question.id}": score for "${dimId}" must be a finite number`
            );
          } else if (value !== 0) {
            if (!scoredInQuestions.has(dimId)) scoredInQuestions.set(dimId, new Set());
            scoredInQuestions.get(dimId).add(question.id);
          }
        }
      }
    }
  }

  // --- results ----------------------------------------------------------
  const resultIds = new Set();
  if (!Array.isArray(results) || results.length < 2) {
    errors.push("quiz must define at least two results");
  } else {
    for (const [i, result] of results.entries()) {
      if (!isPlainObject(result) || typeof result.id !== "string" || result.id === "") {
        errors.push(`results[${i}] must have a non-empty string id`);
        continue;
      }
      if (resultIds.has(result.id)) {
        errors.push(`duplicate result id: "${result.id}"`);
      }
      resultIds.add(result.id);

      if (result.priority !== undefined && !isFiniteNumber(result.priority)) {
        errors.push(`result "${result.id}" priority must be a finite number`);
      }
      if (!isPlainObject(result.target)) {
        errors.push(`result "${result.id}" must define a target object`);
        continue;
      }
      for (const [dimId, value] of Object.entries(result.target)) {
        if (dimensionIds.size > 0 && !dimensionIds.has(dimId)) {
          errors.push(`result "${result.id}" target references unknown dimension "${dimId}"`);
        }
        if (!isFiniteNumber(value)) {
          errors.push(`result "${result.id}" target for "${dimId}" must be a finite number`);
        } else if (value < 0 || value > 100) {
          errors.push(
            `result "${result.id}" target for "${dimId}" must be between 0 and 100 (got ${value})`
          );
        } else if (value <= 5 || value >= 95) {
          warnings.push(
            `result "${result.id}" target for "${dimId}" is extreme (${value}); ` +
              `very few respondents will land near it — check reachability with simulateQuiz()`
          );
        }
      }
    }
  }

  // --- warnings that need a structurally valid quiz ---------------------
  if (errors.length === 0) {
    for (const dim of dimensions) {
      const count = scoredInQuestions.get(dim.id)?.size ?? 0;
      if (count === 0) {
        warnings.push(
          `dimension "${dim.id}" is never scored by any option; it will always normalize to 50`
        );
      } else if (count === 1) {
        warnings.push(
          `dimension "${dim.id}" is scored in only one question; a single answer will swing it`
        );
      }
    }

    if (optionCounts.length > 1 && Math.max(...optionCounts) !== Math.min(...optionCounts)) {
      warnings.push(
        `questions have uneven option counts (${optionCounts.join(", ")}); ` +
          `uniform-random simulation will weight them differently`
      );
    }

    const weightOf = (id) => dimensions.find((d) => d.id === id)?.weight ?? 1;
    for (let a = 0; a < results.length; a++) {
      for (let b = a + 1; b < results.length; b++) {
        let weightedSquares = 0;
        let totalWeight = 0;
        for (const dim of dimensions) {
          const w = weightOf(dim.id);
          const diff = (results[a].target[dim.id] ?? 50) - (results[b].target[dim.id] ?? 50);
          weightedSquares += w * diff * diff;
          totalWeight += w;
        }
        const distance = Math.sqrt(weightedSquares / totalWeight);
        if (distance < 8) {
          warnings.push(
            `results "${results[a].id}" and "${results[b].id}" have very close targets ` +
              `(distance ${distance.toFixed(1)} < 8); respondents will rarely be separated between them`
          );
        }
      }
    }
  }

  return { errors, warnings };
}

/**
 * Validate a quiz config (or an already-defined quiz) without throwing
 * for content problems.
 *
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
export function validateQuiz(quizOrConfig) {
  const { errors, warnings } = collectIssues(quizOrConfig);
  return { ok: errors.length === 0, errors, warnings };
}

/**
 * Validate and normalize a quiz config. Returns a deeply frozen quiz.
 * Throws an Error listing every problem found.
 *
 * Missing option scores count as 0. Missing result target dimensions
 * default to 50. Dimension weight defaults to 1, result priority to 0.
 */
export function defineQuiz(config) {
  const { errors } = collectIssues(config);
  if (errors.length > 0) {
    throw new Error(`Invalid quiz:\n- ${errors.join("\n- ")}`);
  }

  const quiz = {
    id: config.id ?? null,
    title: config.title ?? null,
    description: config.description ?? null,
    dimensions: config.dimensions.map((dim) => ({
      id: dim.id,
      label: dim.label ?? dim.id,
      ...(dim.description !== undefined ? { description: dim.description } : {}),
      weight: dim.weight ?? 1,
    })),
    questions: config.questions.map((question) => ({
      id: question.id,
      text: question.text ?? "",
      options: question.options.map((option) => ({
        id: option.id,
        label: option.label ?? option.id,
        scores: { ...(option.scores ?? {}) },
      })),
    })),
    results: config.results.map((result) => {
      const { id, title, description, target, priority, ...extra } = result;
      return {
        ...extra,
        id,
        title: title ?? id,
        description: description ?? "",
        target: Object.fromEntries(
          config.dimensions.map((dim) => [dim.id, target[dim.id] ?? 50])
        ),
        priority: priority ?? 0,
      };
    }),
  };

  deepFreeze(quiz);
  definedQuizzes.add(quiz);
  return quiz;
}

function ensureQuiz(quizOrConfig) {
  return definedQuizzes.has(quizOrConfig) ? quizOrConfig : defineQuiz(quizOrConfig);
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Score a complete set of answers.
 *
 * @param {object} quizOrConfig A quiz from defineQuiz(), or a raw config.
 * @param {Record<string, string>} answers Map of questionId -> optionId.
 *   Every question must be answered; unknown ids throw.
 * @returns {{ result: object, ranking: Array<{id: string, distance: number, match: number}>,
 *             dimensions: Record<string, number>, answers: Record<string, string> }}
 *
 * Dimension scores are normalized to 0–100 using the minimum and maximum
 * raw score reachable on that dimension across all questions. Results are
 * ranked by weighted RMS distance to their target vectors; ties break by
 * lower priority, then lexical result id. Fully deterministic.
 */
export function scoreQuiz(quizOrConfig, answers) {
  const quiz = ensureQuiz(quizOrConfig);

  if (!isPlainObject(answers)) {
    throw new Error("answers must be an object mapping questionId -> optionId");
  }
  const questionById = new Map(quiz.questions.map((q) => [q.id, q]));
  for (const questionId of Object.keys(answers)) {
    if (!questionById.has(questionId)) {
      throw new Error(`unknown question id in answers: "${questionId}"`);
    }
  }

  const raw = Object.fromEntries(quiz.dimensions.map((d) => [d.id, 0]));
  const min = Object.fromEntries(quiz.dimensions.map((d) => [d.id, 0]));
  const max = Object.fromEntries(quiz.dimensions.map((d) => [d.id, 0]));

  for (const question of quiz.questions) {
    const optionId = answers[question.id];
    if (optionId === undefined) {
      throw new Error(`missing answer for question "${question.id}"`);
    }
    const option = question.options.find((o) => o.id === optionId);
    if (!option) {
      throw new Error(`unknown option id "${optionId}" for question "${question.id}"`);
    }
    for (const dim of quiz.dimensions) {
      const values = question.options.map((o) => o.scores[dim.id] ?? 0);
      min[dim.id] += Math.min(...values);
      max[dim.id] += Math.max(...values);
      raw[dim.id] += option.scores[dim.id] ?? 0;
    }
  }

  const dimensions = {};
  for (const dim of quiz.dimensions) {
    const span = max[dim.id] - min[dim.id];
    dimensions[dim.id] =
      span === 0 ? 50 : round2(clamp(((raw[dim.id] - min[dim.id]) / span) * 100, 0, 100));
  }

  const totalWeight = quiz.dimensions.reduce((sum, d) => sum + d.weight, 0);
  const ranking = quiz.results
    .map((result) => {
      let weightedSquares = 0;
      for (const dim of quiz.dimensions) {
        const diff = dimensions[dim.id] - result.target[dim.id];
        weightedSquares += dim.weight * diff * diff;
      }
      const distance = Math.sqrt(weightedSquares / totalWeight);
      return {
        id: result.id,
        distance: round2(distance),
        match: clamp(Math.round(100 - distance), 0, 100),
        _priority: result.priority,
      };
    })
    .sort(
      (a, b) =>
        a.distance - b.distance ||
        a._priority - b._priority ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
    )
    .map(({ _priority, ...entry }) => entry);

  const result = quiz.results.find((r) => r.id === ranking[0].id);
  return { result, ranking, dimensions, answers: { ...answers } };
}

/** mulberry32: small deterministic PRNG, good enough for balance checks. */
function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Simulate uniform-random respondents to check result balance and
 * reachability before publishing. Deterministic for a given seed.
 *
 * @returns {{ samples: number, seed: number,
 *             distribution: Array<{id: string, count: number, percent: number}>,
 *             unreachable: string[] }}
 */
export function simulateQuiz(quizOrConfig, { samples = 10000, seed = 1 } = {}) {
  const quiz = ensureQuiz(quizOrConfig);
  if (!Number.isInteger(samples) || samples <= 0) {
    throw new Error("samples must be a positive integer");
  }
  if (!isFiniteNumber(seed)) {
    throw new Error("seed must be a finite number");
  }

  const random = mulberry32(seed);
  const counts = new Map(quiz.results.map((r) => [r.id, 0]));

  for (let i = 0; i < samples; i++) {
    const answers = {};
    for (const question of quiz.questions) {
      const index = Math.floor(random() * question.options.length);
      answers[question.id] = question.options[index].id;
    }
    const { result } = scoreQuiz(quiz, answers);
    counts.set(result.id, counts.get(result.id) + 1);
  }

  const distribution = [...counts.entries()]
    .map(([id, count]) => ({
      id,
      count,
      percent: round2((count / samples) * 100),
    }))
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  return {
    samples,
    seed,
    distribution,
    unreachable: distribution.filter((d) => d.count === 0).map((d) => d.id),
  };
}

// --- URL-hash-safe result encoding (Node + browser, no Buffer) ----------

const BASE64_ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes) {
  if (typeof btoa === "function") {
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += BASE64_ALPHABET[a >> 2];
    out += BASE64_ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? "=" : BASE64_ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? "=" : BASE64_ALPHABET[c & 63];
  }
  return out;
}

function base64ToBytes(base64) {
  if (typeof atob === "function") {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  }
  const clean = base64.replace(/=+$/, "");
  const bytes = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = BASE64_ALPHABET.indexOf(char);
    if (value === -1) throw new Error(`invalid base64 character: "${char}"`);
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Encode a JSON-serializable payload (e.g. a quiz result) as a
 * URL-hash-safe base64url string. UTF-8 safe, including CJK text.
 */
export function encodeResult(payload) {
  const json = JSON.stringify(payload);
  if (json === undefined) {
    throw new Error("payload must be JSON-serializable");
  }
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64(bytes)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

/** Decode a string produced by encodeResult(). Throws on invalid input. */
export function decodeResult(encoded) {
  if (typeof encoded !== "string" || encoded === "") {
    throw new Error("encoded result must be a non-empty string");
  }
  let base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
  while (base64.length % 4 !== 0) base64 += "=";
  const bytes = base64ToBytes(base64);
  return JSON.parse(new TextDecoder().decode(bytes));
}
