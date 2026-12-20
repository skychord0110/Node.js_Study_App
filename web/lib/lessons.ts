// ビルド時（サーバー側）だけで使う。content/ 以下を読み込んで HTML に変換する。
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import type { Chapter, Lesson, LessonMeta, QuizQuestion } from "./types";

const CONTENT_DIR = path.join(process.cwd(), "content");

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// コードブロックに行番号を付ける（解説で「3行目」のように参照できるように）
marked.use({
  renderer: {
    code({ text, lang }) {
      const lines = text.replace(/\n$/, "").split("\n");
      const numbered = lines.length >= 3 && lang !== "text";
      const body = lines.map((l) => `<span class="line">${escapeHtml(l) || " "}</span>`).join("");
      const label = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : "";
      return `<pre class="code${numbered ? " numbered" : ""}">${label}<code>${body}</code></pre>\n`;
    },
  },
});
const LESSON_DIR = path.join(CONTENT_DIR, "lessons");

export function getChapters(): Chapter[] {
  const raw = fs.readFileSync(path.join(CONTENT_DIR, "chapters.yml"), "utf8");
  // gray-matter の YAML パーサーを流用する
  const { data } = matter(`---\nchapters:\n${raw.replace(/^/gm, "  ")}\n---\n`);
  return (data.chapters as Chapter[]).sort((a, b) => a.number - b.number);
}

function load(file: string): Lesson {
  const raw = fs.readFileSync(path.join(LESSON_DIR, file), "utf8");
  const { data, content } = matter(raw);
  const slug = file.replace(/\.md$/, "");
  const quiz = (data.quiz ?? []) as QuizQuestion[];
  quiz.forEach((q, i) => {
    q.id = `${slug}#${i}`;
    if (q.answer < 0 || q.answer >= q.choices.length) {
      throw new Error(`${file}: quiz ${i} の answer が範囲外です`);
    }
  });
  return {
    slug,
    title: data.title,
    chapter: data.chapter,
    order: data.order,
    label: `${data.chapter}-${data.order}`,
    minutes: data.minutes ?? 5,
    summary: data.summary ?? "",
    goals: data.goals ?? [],
    keyPoints: data.keyPoints ?? [],
    questionIds: quiz.map((q) => q.id),
    html: marked.parse(content, { async: false }),
    quiz,
  };
}

let cache: Lesson[] | undefined;

/** 章 → 章内の順番で並べた全レッスン */
export function getAllLessons(): Lesson[] {
  cache ??= fs
    .readdirSync(LESSON_DIR)
    .filter((f) => f.endsWith(".md"))
    .map(load)
    .sort((a, b) => a.chapter - b.chapter || a.order - b.order);
  return cache;
}

export function getLesson(slug: string): Lesson | undefined {
  return getAllLessons().find((l) => l.slug === slug);
}

export function toMeta(l: Lesson): LessonMeta {
  const { slug, title, chapter, order, label, minutes, summary, questionIds } = l;
  return { slug, title, chapter, order, label, minutes, summary, questionIds };
}
