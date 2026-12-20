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

export type Stage = "read" | "write" | "build";

export const STAGE_LABELS: Record<Stage, { label: string; desc: string }> = {
  read: { label: "STEP1 読める", desc: "文法と Node.js の動きがわかる" },
  write: { label: "STEP2 書ける", desc: "API・Lambda・DB アクセスを書ける" },
  build: { label: "STEP3 作れる・直せる", desc: "読解・設計・改修ができる" },
};

export type Chapter = {
  number: number;
  title: string;
  stage: Stage;
  /** この章を終えるとできるようになること */
  goal: string;
};

export type LessonMeta = {
  slug: string;
  title: string;
  chapter: number;
  order: number;
  /** 表示用の番号 例: "2-3" */
  label: string;
  minutes: number;
  summary: string;
  /** このレッスンのクイズの問題 id（習得度の計算に使う） */
  questionIds: string[];
};

export type Lesson = LessonMeta & {
  html: string;
  /** このレッスンで身につくこと */
  goals: string[];
  /** 覚えておくこと（まとめ） */
  keyPoints: string[];
  quiz: QuizQuestion[];
};
