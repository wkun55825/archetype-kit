export interface DimensionConfig {
  id: string;
  label?: string;
  description?: string;
  /** Weight in distance calculation. Default 1. Must be > 0. */
  weight?: number;
}

export interface OptionConfig {
  id: string;
  label?: string;
  /** Points per dimension id. Missing dimensions count as 0. */
  scores?: Record<string, number>;
}

export interface QuestionConfig {
  id: string;
  text?: string;
  options: OptionConfig[];
}

export interface ResultConfig {
  id: string;
  title?: string;
  description?: string;
  /** Target vector in normalized 0–100 space. Missing dimensions default to 50. */
  target: Record<string, number>;
  /** Tie-break priority; lower wins. Default 0. */
  priority?: number;
  [extra: string]: unknown;
}

export interface QuizConfig {
  id?: string;
  title?: string;
  description?: string;
  dimensions: DimensionConfig[];
  questions: QuestionConfig[];
  results: ResultConfig[];
}

export interface Dimension {
  id: string;
  label: string;
  description?: string;
  weight: number;
}

export interface QuizOption {
  id: string;
  label: string;
  scores: Record<string, number>;
}

export interface Question {
  id: string;
  text: string;
  options: QuizOption[];
}

export interface QuizResult {
  id: string;
  title: string;
  description: string;
  target: Record<string, number>;
  priority: number;
  [extra: string]: unknown;
}

export interface Quiz {
  id: string | null;
  title: string | null;
  description: string | null;
  dimensions: Dimension[];
  questions: Question[];
  results: QuizResult[];
}

export interface ValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface RankingEntry {
  id: string;
  /** Weighted RMS distance to the result target (0–100 scale). */
  distance: number;
  /** round(100 - distance), clamped to 0–100. */
  match: number;
}

export interface ScoreOutcome {
  result: QuizResult;
  ranking: RankingEntry[];
  /** Normalized dimension scores, 0–100. */
  dimensions: Record<string, number>;
  answers: Record<string, string>;
}

export interface SimulationOptions {
  samples?: number;
  seed?: number;
}

export interface DistributionEntry {
  id: string;
  count: number;
  percent: number;
}

export interface SimulationOutcome {
  samples: number;
  seed: number;
  distribution: DistributionEntry[];
  /** Result ids no simulated respondent reached. */
  unreachable: string[];
}

export declare function validateQuiz(quizOrConfig: Quiz | QuizConfig): ValidationReport;
export declare function defineQuiz(config: QuizConfig): Quiz;
export declare function scoreQuiz(
  quizOrConfig: Quiz | QuizConfig,
  answers: Record<string, string>
): ScoreOutcome;
export declare function simulateQuiz(
  quizOrConfig: Quiz | QuizConfig,
  options?: SimulationOptions
): SimulationOutcome;
export declare function encodeResult(payload: unknown): string;
export declare function decodeResult<T = unknown>(encoded: string): T;
