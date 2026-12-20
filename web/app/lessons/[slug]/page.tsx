import Link from "next/link";
import { notFound } from "next/navigation";
import { getAllLessons, getLesson } from "@/lib/lessons";
import { TRACK_LABELS } from "@/lib/types";
import Quiz from "@/components/Quiz";

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllLessons().map((l) => ({ slug: l.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return { title: `${getLesson(slug)?.title ?? ""} | Node.js 通勤ラーニング` };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const lessons = getAllLessons();
  const index = lessons.findIndex((l) => l.slug === slug);
  if (index < 0) notFound();
  const lesson = lessons[index];
  const next = lessons[index + 1];

  return (
    <article>
      <p className="crumb">
        <Link href="/">ホーム</Link> / {TRACK_LABELS[lesson.track]} ・ 約{lesson.minutes}分
      </p>
      <h1>{lesson.title}</h1>
      <div className="lesson-body" dangerouslySetInnerHTML={{ __html: lesson.html }} />
      <h2 className="quiz-heading">✍️ 確認クイズ</h2>
      <Quiz
        slug={lesson.slug}
        questions={lesson.quiz}
        next={next ? { slug: next.slug, title: next.title } : undefined}
      />
    </article>
  );
}
