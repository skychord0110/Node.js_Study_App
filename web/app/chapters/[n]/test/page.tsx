import { Target } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllLessons, getChapters, toMeta } from "@/lib/lessons";
import ChapterTest from "@/components/ChapterTest";

export const dynamicParams = false;

export function generateStaticParams() {
  return getChapters().map((c) => ({ n: String(c.number) }));
}

export async function generateMetadata({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  return { title: `第${n}章 章末テスト | Node.js 通勤ラーニング` };
}

export default async function ChapterTestPage({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  const chapters = getChapters();
  const chapter = chapters.find((c) => String(c.number) === n);
  if (!chapter) notFound();
  const lessons = getAllLessons().filter((l) => l.chapter === chapter.number);
  const questions = lessons.flatMap((l) => l.quiz.map((q) => ({ ...q, lessonTitle: `${l.label} ${l.title}` })));
  const nextChapter = chapters.find((c) => c.number === chapter.number + 1);

  return (
    <>
      <p className="crumb"><Link href={`/curriculum/#ch-${chapter.number}`}>第{chapter.number}章 {chapter.title}</Link></p>
      <h1>第{chapter.number}章 章末テスト</h1>
      <p className="chapter-goal"><Target size={14} /> {chapter.goal}</p>
      <ChapterTest
        chapter={chapter.number}
        lessons={lessons.map(toMeta)}
        questions={questions}
        nextChapter={nextChapter ? { number: nextChapter.number, title: nextChapter.title } : undefined}
      />
    </>
  );
}
