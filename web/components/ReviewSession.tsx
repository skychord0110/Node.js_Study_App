"use client";
import Link from "next/link";
import { useState } from "react";
import { dueReviews, jstDate, recordAnswer, updateProgress } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import type { QuizQuestion } from "@/lib/types";
import QuestionCard from "./QuestionCard";

type Props = { questions: Record<string, QuizQuestion & { lessonTitle: string }> };

export default function ReviewSession({ questions }: Props) {
  const { progress, today, ready } = useProgress();
  // セッション開始時点の出題リストを固定する（解答で reviews が変わっても順番が崩れないように）
  const [queue, setQueue] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  if (!ready) return null;
  const due = dueReviews(progress, today).filter((id) => questions[id]);

  if (queue === null) {
    if (due.length === 0) {
      return (
        <div className="result">
          <p>今日復習する問題はありません 🎉</p>
          <p className="muted">クイズで間違えた問題は、翌日 → 3日後 → 7日後 → 14日後に再出題されます。</p>
          <Link className="cta" href="/">ホームへ</Link>
        </div>
      );
    }
    return (
      <div className="result">
        <p>{due.length} 問の復習があります（1問30秒ほど）</p>
        <button className="cta" onClick={() => setQueue(due)}>復習をはじめる</button>
      </div>
    );
  }

  if (index >= queue.length) {
    return (
      <div className="result">
        <p className="result-score">{correctCount} / {queue.length} 問正解</p>
        <p className="muted">正解した問題は次の復習まで間隔が空きます。</p>
        <Link className="cta" href="/">ホームへ</Link>
      </div>
    );
  }

  const q = questions[queue[index]];
  return (
    <>
      <p className="quiz-count">{index + 1} / {queue.length} ・ {q.lessonTitle}</p>
      <QuestionCard
        key={q.id}
        question={q}
        onAnswered={(correct) => {
          if (correct) setCorrectCount((c) => c + 1);
          updateProgress((p) => recordAnswer(p, q.id, correct, jstDate()));
        }}
        onNext={() => setIndex((i) => i + 1)}
        nextLabel={index + 1 < queue.length ? "次の問題へ" : "結果を見る"}
      />
    </>
  );
}
