"use client";
import { Award, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { jstDate, PASS_RATE, recordAnswer, recordChapterTest, updateProgress } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import type { LessonMeta, QuizQuestion } from "@/lib/types";
import QuestionCard from "./QuestionCard";

const MAX_QUESTIONS = 10;

type Props = {
  chapter: number;
  lessons: LessonMeta[];
  questions: (QuizQuestion & { lessonTitle: string })[];
  nextChapter?: { number: number; title: string };
};

function pick<T>(items: T[], n: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

export default function ChapterTest({ chapter, lessons, questions, nextChapter }: Props) {
  const { progress, ready } = useProgress();
  const [queue, setQueue] = useState<typeof questions | null>(null);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [wrong, setWrong] = useState<string[]>([]);

  if (!ready) return null;
  const remaining = lessons.filter((l) => !progress.completed[l.slug]);
  const best = progress.chapterTests[chapter];

  if (queue === null) {
    if (remaining.length > 0 && !progress.freeOrder) {
      return (
        <div className="result">
          <p>章末テストは、この章のレッスンをすべて終えると受けられます。</p>
          <p className="muted">残り：{remaining.map((l) => l.label).join("、")}</p>
          <Link className="cta" href={`/lessons/${remaining[0].slug}/`}>{remaining[0].label} {remaining[0].title} <ChevronRight size={18} /></Link>
        </div>
      );
    }
    const count = Math.min(MAX_QUESTIONS, questions.length);
    return (
      <div className="result">
        <p>この章の問題から <strong>{count}問</strong> をランダムに出題します。<br />{PASS_RATE * 100}% 以上で合格です。</p>
        {best && <p className="muted">これまでの最高：{Math.round(best.best * 100)}% {best.passedAt && `（${best.passedAt} 合格）`}</p>}
        <button className="cta" onClick={() => { setQueue(pick(questions, count)); setIndex(0); setScore(0); setWrong([]); }}>
          テストをはじめる
        </button>
      </div>
    );
  }

  if (index >= queue.length) {
    const rate = score / queue.length;
    const passed = rate >= PASS_RATE;
    return (
      <div className="result">
        <p className="result-score">{passed ? <><Award size={28} className="st-award" /> 合格</> : "もう少し"}</p>
        <p>{score} / {queue.length} 問正解（{Math.round(rate * 100)}%）</p>
        {wrong.length > 0 && (
          <div className="wrong-list">
            <p className="muted">間違えた問題のレッスン（読み直すと効果的です）：</p>
            <ul>{[...new Set(wrong)].map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        )}
        <div className="result-actions">
          {passed && nextChapter && (
            <Link className="cta" href={`/curriculum/#ch-${nextChapter.number}`}>第{nextChapter.number}章 {nextChapter.title} へ <ChevronRight size={18} /></Link>
          )}
          <button className="cta cta-secondary" onClick={() => setQueue(null)}>もう一度受ける</button>
          <Link className="cta cta-secondary" href="/">ホームへ</Link>
        </div>
      </div>
    );
  }

  const q = queue[index];
  return (
    <>
      <p className="quiz-count">{index + 1} / {queue.length} ・ {q.lessonTitle}</p>
      <QuestionCard
        key={`${index}-${q.id}`}
        question={q}
        onAnswered={(correct) => {
          if (correct) setScore((s) => s + 1);
          else setWrong((w) => [...w, q.lessonTitle]);
          updateProgress((p) => recordAnswer(p, q.id, correct, jstDate()));
        }}
        onNext={() => {
          if (index + 1 >= queue.length) {
            const finalScore = score; // 最後の問題の正誤は onAnswered で score に反映済み
            updateProgress((p) => recordChapterTest(p, chapter, finalScore, queue.length, jstDate()));
          }
          setIndex((i) => i + 1);
        }}
        nextLabel={index + 1 < queue.length ? "次の問題へ" : "結果を見る"}
      />
    </>
  );
}
