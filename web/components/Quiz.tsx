"use client";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { completeLesson, jstDate, recordAnswer, updateProgress } from "@/lib/progress";
import type { QuizQuestion } from "@/lib/types";
import QuestionCard from "./QuestionCard";

type Props = {
  slug: string;
  questions: QuizQuestion[];
  next?: { href: string; title: string };
};

export default function Quiz({ slug, questions, next }: Props) {
  const [round, setRound] = useState(0);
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

  const retry = () => {
    setRound((r) => r + 1);
    setIndex(0);
    setScore(0);
  };

  if (finished) {
    const perfect = score === questions.length;
    return (
      <div className="result">
        <p className="result-score">{score} / {questions.length} 問正解</p>
        <p>{perfect ? "全問正解。このレッスンは習得です。" : "間違えた問題は明日の復習に出てきます。復習で正解すると習得になります。"}</p>
        <div className="result-actions">
          {next && <Link className="cta" href={next.href}>次へ：{next.title} <ChevronRight size={18} /></Link>}
          {!perfect && <button className="cta cta-secondary" onClick={retry}>もう一度解く</button>}
          <Link className="cta cta-secondary" href="/">ホームへ</Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <p className="quiz-count">{index + 1} / {questions.length}</p>
      <QuestionCard
        key={`${round}-${questions[index].id}`}
        question={questions[index]}
        onAnswered={handleAnswered}
        onNext={handleNext}
        nextLabel={index + 1 < questions.length ? "次の問題へ" : "結果を見る"}
      />
    </>
  );
}
