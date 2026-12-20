import { getAllLessons } from "@/lib/lessons";
import type { QuizQuestion } from "@/lib/types";
import ReviewSession from "@/components/ReviewSession";

export const metadata = { title: "復習 | Node.js 通勤ラーニング" };

export default function ReviewPage() {
  const questions: Record<string, QuizQuestion & { lessonTitle: string }> = {};
  for (const l of getAllLessons()) {
    for (const q of l.quiz) questions[q.id] = { ...q, lessonTitle: l.title };
  }
  return (
    <>
      <h1>🔁 今日の復習</h1>
      <ReviewSession questions={questions} />
    </>
  );
}
