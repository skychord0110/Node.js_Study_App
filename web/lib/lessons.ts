// ビルド時（サーバー側）だけで使う。content/lessons/*.md を読み込んで HTML に変換する。
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";
import type { Lesson, LessonMeta, QuizQuestion } from "./types";

const LESSON_DIR = path.join(process.cwd(), "content", "lessons");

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
    track: data.track,
    order: data.order,
    minutes: data.minutes ?? 5,
    summary: data.summary ?? "",
    html: marked.parse(content, { async: false }),
    quiz,
  };
}

export function getAllLessons(): Lesson[] {
  return fs
    .readdirSync(LESSON_DIR)
    .filter((f) => f.endsWith(".md"))
    .map(load)
    .sort((a, b) => a.order - b.order);
}

export function getLesson(slug: string): Lesson | undefined {
  return getAllLessons().find((l) => l.slug === slug);
}

export function toMeta(l: Lesson): LessonMeta {
  const { slug, title, track, order, minutes, summary } = l;
  return { slug, title, track, order, minutes, summary };
}
