import { ChevronLeft, ChevronRight, NotebookPen, PencilLine, Target } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllLessons, getChapters, getLesson, toMeta } from "@/lib/lessons";
import LessonGate from "@/components/LessonGate";
import Quiz from "@/components/Quiz";

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllLessons().map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const l = getLesson(slug);
  return { title: `${l?.label} ${l?.title ?? ""} | Node.js 通勤ラーニング` };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lessons = getAllLessons();
  const index = lessons.findIndex((l) => l.slug === slug);
  if (index < 0) notFound();
  const lesson = lessons[index];
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  const chapter = getChapters().find((c) => c.number === lesson.chapter);
  const isChapterEnd = next?.chapter !== lesson.chapter;

  return (
    <article>
      <p className="crumb">
        <Link href={`/curriculum/#ch-${lesson.chapter}`}>第{lesson.chapter}章 {chapter?.title}</Link> ・ 約{lesson.minutes}分
      </p>
      <h1><span className="lesson-no">{lesson.label}</span>{lesson.title}</h1>
      <LessonGate lessons={lessons.map(toMeta)} index={index}>
        <section className="goals">
          <h2><Target size={18} /> このレッスンで身につくこと</h2>
          <ul>{lesson.goals.map((g) => <li key={g}>{g}</li>)}</ul>
        </section>
        <div className="lesson-body" dangerouslySetInnerHTML={{ __html: lesson.html }} />
        <section className="keypoints">
          <h2><NotebookPen size={18} /> 覚えておくこと</h2>
          <ol>{lesson.keyPoints.map((k) => <li key={k}>{k}</li>)}</ol>
        </section>
        <h2 className="quiz-heading"><PencilLine size={20} /> 確認クイズ</h2>
        <p className="muted">上の「覚えておくこと」を思い出しながら答えましょう。間違えた問題は復習に出てきます。</p>
        <Quiz
          slug={lesson.slug}
          questions={lesson.quiz}
          next={
            isChapterEnd
              ? { href: `/chapters/${lesson.chapter}/test/`, title: `第${lesson.chapter}章の章末テスト` }
              : { href: `/lessons/${next.slug}/`, title: `${next.label} ${next.title}` }
          }
        />
      </LessonGate>
      <nav className="pager">
        {prev ? <Link href={`/lessons/${prev.slug}/`}><ChevronLeft size={16} /> {prev.label}</Link> : <span />}
        <Link href="/curriculum/">目次</Link>
        {next ? <Link href={`/lessons/${next.slug}/`}>{next.label} <ChevronRight size={16} /></Link> : <span />}
      </nav>
    </article>
  );
}
