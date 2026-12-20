"use client";
import { ArrowRight, Award, ChevronRight, Circle, CircleCheck, CirclePlay, Flag, Flame, RotateCcw } from "lucide-react";
import Link from "next/link";
import { dueReviews, lessonStatus, nextLessonIndex, streak } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import type { Chapter, LessonMeta } from "@/lib/types";

export default function HomeDashboard({ chapters, lessons }: { chapters: Chapter[]; lessons: LessonMeta[] }) {
  const { progress, today, ready } = useProgress();
  const statuses = lessons.map((_, i) => lessonStatus(progress, lessons, i));
  const masteredCount = statuses.filter((s) => s === "mastered").length;
  const nextIndex = nextLessonIndex(progress, lessons);
  const next = lessons[nextIndex];
  const reviewCount = ready ? dueReviews(progress, today).length : 0;
  const days = ready ? streak(progress, today) : 0;
  const studiedToday = progress.studyDays.includes(today);
  const nextChapter = chapters.find((c) => c.number === next?.chapter);
  // 章のレッスンを全部終えたのに章末テスト未合格の章があれば案内する
  const pendingTest = chapters.find(
    (c) =>
      !progress.chapterTests[c.number]?.passedAt &&
      lessons.filter((l) => l.chapter === c.number).every((l) => progress.completed[l.slug]),
  );

  return (
    <>
      <section className="stats">
        <div className="stat">
          <div className="stat-value"><Flame size={20} className="st-flame" /> {days}</div>
          <div className="stat-label">{studiedToday ? "連続日数・今日済" : "連続日数"}</div>
        </div>
        <div className="stat">
          <div className="stat-value">{masteredCount}/{lessons.length}</div>
          <div className="stat-label">習得レッスン</div>
        </div>
        <div className="stat">
          <div className="stat-value">{reviewCount}</div>
          <div className="stat-label">今日の復習</div>
        </div>
      </section>

      <div className="progressbar"><div style={{ width: `${(masteredCount / lessons.length) * 100}%` }} /></div>

      {reviewCount > 0 && (
        <Link href="/review/" className="cta cta-secondary"><RotateCcw size={18} /> まずは復習（{reviewCount}問・約{Math.ceil(reviewCount / 2)}分）</Link>
      )}
      {pendingTest && (
        <Link href={`/chapters/${pendingTest.number}/test/`} className="cta cta-secondary">
          <Flag size={18} /> 第{pendingTest.number}章の章末テストに挑戦
        </Link>
      )}
      {next ? (
        <Link href={`/lessons/${next.slug}/`} className="cta">
          <small>第{next.chapter}章 {nextChapter?.title}</small>
          <span className="cta-main">{next.label} {next.title} <ChevronRight size={20} /></span>
          <small>約{next.minutes}分</small>
        </Link>
      ) : (
        <p className="cta cta-done">全レッスン完了。復習と章末テストで定着させましょう</p>
      )}

      <div className="section-head">
        <h2>カリキュラム</h2>
        <Link href="/curriculum/">目次を見る <ArrowRight size={14} /></Link>
      </div>
      <ul className="chapter-list">
        {chapters.map((c) => {
          const idx = lessons.map((l, i) => ({ l, i })).filter(({ l }) => l.chapter === c.number);
          const mastered = idx.filter(({ i }) => statuses[i] === "mastered").length;
          const isCurrent = c.number === next?.chapter;
          const passed = !!progress.chapterTests[c.number]?.passedAt;
          return (
            <li key={c.number}>
              <Link href={`/curriculum/#ch-${c.number}`} className={isCurrent ? "current" : ""}>
                <span className="chapter-row">
                  <span className="chapter-name"><span className={`check ${passed ? "st-award" : isCurrent ? "st-current" : mastered === idx.length ? "st-mastered" : "st-new"}`}>{passed ? <Award size={18} /> : isCurrent ? <CirclePlay size={18} /> : mastered === idx.length ? <CircleCheck size={18} /> : <Circle size={18} />}</span>第{c.number}章 {c.title}</span>
                  <span className="chapter-count">{mastered}/{idx.length}</span>
                </span>
                <span className="mini-bar"><span style={{ width: `${(mastered / idx.length) * 100}%` }} /></span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
