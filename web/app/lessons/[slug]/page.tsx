import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllLessons, getChapters, getLesson } from "@/lib/lessons";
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

  return (
    <article>
      <p className="crumb">
        <Link href={`/curriculum/#ch-${lesson.chapter}`}>第{lesson.chapter}章 {chapter?.title}</Link> ・ 約{lesson.minutes}分
      </p>
      <h1><span className="lesson-no">{lesson.label}</span>{lesson.title}</h1>
      <div className="lesson-body" dangerouslySetInnerHTML={{ __html: lesson.html }} />
      <h2 className="quiz-heading">✍️ 確認クイズ</h2>
      <Quiz
        slug={lesson.slug}
        questions={lesson.quiz}
        next={next ? { slug: next.slug, title: `${next.label} ${next.title}` } : undefined}
      />
      <nav className="pager">
        {prev ? <Link href={`/lessons/${prev.slug}/`}>← {prev.label}</Link> : <span />}
        <Link href="/curriculum/">目次</Link>
        {next ? <Link href={`/lessons/${next.slug}/`}>{next.label} →</Link> : <span />}
      </nav>
    </article>
  );
}
