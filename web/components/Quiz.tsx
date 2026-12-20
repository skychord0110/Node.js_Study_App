"use client";
import Link from "next/link";
import { useState } from "react";
import { completeLesson, jstDate, recordAnswer, updateProgress } from "@/lib/progress";
import type { QuizQuestion } from "@/lib/types";
import QuestionCard from "./QuestionCard";

type Props = {
  slug: string;
  questions: QuizQuestion[];
  next?: { slug: string; title: string };
};

export default function Quiz({ slug, questions, next }: Props) {
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const finished = index >= questions.length;

  const handleAnswered = (correct: boolean) => {
    if (correct) setScore((s) => s + 1);
    updateProgress((p) => recordAnswer(p, questions[index].id, correct, jstDate()));
  };

  const handleNext = () => {
    const nextIndex = index + 1;
    if (nextIndex >= questions.length) updateProgress((p) => completeLesson(p, slug, jstDate()));
    setIndex(nextIndex);
  };

  if (finished) {
    return (
      <div className="result">
        <p className="result-score">{score} / {questions.length} 問正解</p>
        <p>{score === questions.length ? "完璧です！" : "間違えた問題は明日の復習に出てきます。"}</p>
        <div className="result-actions">
          {next && <Link className="cta" href={`/lessons/${next.slug}/`}>▶ 次：{next.title}</Link>}
          <Link className="cta cta-secondary" href="/">ホームへ</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <p className="quiz-count">{index + 1} / {questions.length}</p>
      <QuestionCard
        key={questions[index].id}
        question={questions[index]}
        onAnswered={handleAnswered}
        onNext={handleNext}
        nextLabel={index + 1 < questions.length ? "次の問題へ" : "結果を見る"}
      />
    </>
  );
}
