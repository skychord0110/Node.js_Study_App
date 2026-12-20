"use client";
import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { QuizQuestion } from "@/lib/types";

/** 選択肢の並びを毎回シャッフルして、位置で覚えてしまうのを防ぐ */
function shuffledOrder(n: number): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

type Props = {
  question: QuizQuestion;
  onAnswered: (correct: boolean) => void;
  onNext: () => void;
  nextLabel: string;
};

export default function QuestionCard({ question, onAnswered, onNext, nextLabel }: Props) {
  // サーバー側の HTML と一致させるため、最初は元の順番で描画し、表示後にシャッフルする
  const [order, setOrder] = useState(() => question.choices.map((_, i) => i));
  useEffect(() => setOrder(shuffledOrder(question.choices.length)), [question.choices.length]);
  const [selected, setSelected] = useState<number | null>(null);
  const answered = selected !== null;

  const choose = (i: number) => {
    if (answered) return;
    setSelected(i);
    onAnswered(i === question.answer);
  };

  return (
    <div className="question">
      <p className="question-text">{question.question}</p>
      {question.code && <pre><code>{question.code}</code></pre>}
      <div className="choices">
        {order.map((i) => {
          let cls = "choice";
          if (answered && i === question.answer) cls += " correct";
          else if (answered && i === selected) cls += " wrong";
          return (
            <button key={i} className={cls} onClick={() => choose(i)} disabled={answered}>
              {question.choices[i]}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`explanation ${selected === question.answer ? "ok" : "ng"}`}>
          <strong className="verdict">{selected === question.answer ? <><Check size={18} /> 正解</> : <><X size={18} /> 不正解<small>復習リストに追加しました</small></>}</strong>
          <p>{question.explanation}</p>
          <button className="next" onClick={onNext}>{nextLabel}</button>
        </div>
      )}
    </div>
  );
}
