export type QuizQuestion = {
  id: string;
  question: string;
  /** 問題文と一緒に表示するコード（任意） */
  code?: string;
  choices: string[];
  /** 正解の choices インデックス */
  answer: number;
  explanation: string;
};

export type Track = "js-basics" | "node-core" | "practice" | "code-reading" | "design";

export type LessonMeta = {
  slug: string;
  title: string;
  track: Track;
  order: number;
  minutes: number;
  summary: string;
};

export type Lesson = LessonMeta & {
  html: string;
  quiz: QuizQuestion[];
};

export const TRACK_LABELS: Record<Track, string> = {
  "js-basics": "JS/TS基礎",
  "node-core": "Node.jsの核心",
  practice: "実務パターン",
  "code-reading": "コードを読む",
  design: "設計演習",
};
