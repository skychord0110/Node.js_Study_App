"use client";
import Link from "next/link";
import { dueReviews, streak } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import type { Chapter, LessonMeta } from "@/lib/types";

export default function HomeDashboard({ chapters, lessons }: { chapters: Chapter[]; lessons: LessonMeta[] }) {
  const { progress, today, ready } = useProgress();
  const doneCount = lessons.filter((l) => progress.completed[l.slug]).length;
  const next = lessons.find((l) => !progress.completed[l.slug]);
  const reviewCount = ready ? dueReviews(progress, today).length : 0;
  const days = ready ? streak(progress, today) : 0;
  const studiedToday = progress.studyDays.includes(today);
  const nextChapter = chapters.find((c) => c.number === next?.chapter);

  return (
    <>
      <section className="stats">
        <div className="stat">
          <div className="stat-value">🔥 {days}</div>
          <div className="stat-label">{studiedToday ? "連続日数 ✓" : "連続日数"}</div>
        </div>
        <div className="stat">
          <div className="stat-value">{doneCount}/{lessons.length}</div>
          <div className="stat-label">完了レッスン</div>
        </div>
        <div className="stat">
          <div className="stat-value">{reviewCount}</div>
          <div className="stat-label">今日の復習</div>
        </div>
      </section>

      <div className="progressbar"><div style={{ width: `${(doneCount / lessons.length) * 100}%` }} /></div>

      {reviewCount > 0 && (
        <Link href="/review/" className="cta cta-secondary">🔁 間違えた問題を復習する（{reviewCount}問）</Link>
      )}
      {next ? (
        <Link href={`/lessons/${next.slug}/`} className="cta">
          <small>第{next.chapter}章 {nextChapter?.title}</small>
          ▶ {next.label} {next.title}
          <small>約{next.minutes}分</small>
        </Link>
      ) : (
        <p className="cta cta-done">🎉 全レッスン完了！復習で定着させましょう</p>
      )}

      <div className="section-head">
        <h2>カリキュラム</h2>
        <Link href="/curriculum/">目次を見る →</Link>
      </div>
      <ul className="chapter-list">
        {chapters.map((c) => {
          const items = lessons.filter((l) => l.chapter === c.number);
          const done = items.filter((l) => progress.completed[l.slug]).length;
          const isCurrent = c.number === next?.chapter;
          return (
            <li key={c.number}>
              <Link href={`/curriculum/#ch-${c.number}`} className={isCurrent ? "current" : ""}>
                <span className="chapter-row">
                  <span>{done === items.length ? "✅" : isCurrent ? "▶️" : "⬜"} 第{c.number}章 {c.title}</span>
                  <span className="chapter-count">{done}/{items.length}</span>
                </span>
                <span className="mini-bar"><span style={{ width: `${(done / items.length) * 100}%` }} /></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
