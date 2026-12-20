"use client";
import Link from "next/link";
import { dueReviews, streak } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import { TRACK_LABELS, type LessonMeta, type Track } from "@/lib/types";

export default function HomeDashboard({ lessons }: { lessons: LessonMeta[] }) {
  const { progress, today, ready } = useProgress();
  const doneCount = lessons.filter((l) => progress.completed[l.slug]).length;
  const next = lessons.find((l) => !progress.completed[l.slug]);
  const reviewCount = ready ? dueReviews(progress, today).length : 0;
  const days = ready ? streak(progress, today) : 0;
  const studiedToday = progress.studyDays.includes(today);

  const tracks = [...new Set(lessons.map((l) => l.track))] as Track[];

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
          ▶ 次のレッスン：{next.title}
          <small>約{next.minutes}分</small>
        </Link>
      ) : (
        <p className="cta cta-done">🎉 全レッスン完了！復習で定着させましょう</p>
      )}

      {tracks.map((track) => (
        <section key={track}>
          <h2 className="track-title">{TRACK_LABELS[track]}</h2>
          <ul className="lesson-list">
            {lessons.filter((l) => l.track === track).map((l) => (
              <li key={l.slug}>
                <Link href={`/lessons/${l.slug}/`}>
                  <span className="check">{progress.completed[l.slug] ? "✅" : "⬜"}</span>
                  <span className="lesson-text">
                    <strong>{l.title}</strong>
                    <small>{l.summary}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
