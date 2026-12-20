"use client";
import Link from "next/link";
import { useProgress } from "@/lib/useProgress";
import { STAGE_LABELS, type Chapter, type LessonMeta, type Stage } from "@/lib/types";

type Props = { chapters: Chapter[]; lessons: LessonMeta[] };

export default function CurriculumView({ chapters, lessons }: Props) {
  const { progress } = useProgress();
  const next = lessons.find((l) => !progress.completed[l.slug]);
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const stages = Object.keys(STAGE_LABELS) as Stage[];

  return (
    <>
      <h1>📚 カリキュラム目次</h1>
      <p className="muted">
        全{chapters.length}章・{lessons.length}レッスン（合計 約{Math.round(totalMinutes / 60 * 10) / 10}時間）。
        1日2レッスンで約{Math.ceil(lessons.length / 2)}日。上から順に進めるのがおすすめです。
      </p>

      <ol className="roadmap">
        {stages.map((s) => (
          <li key={s}>
            <strong>{STAGE_LABELS[s].label}</strong>
            <span>{STAGE_LABELS[s].desc}</span>
          </li>
        ))}
      </ol>

      {stages.map((stage) => (
        <section key={stage}>
          <h2 className="stage-title">{STAGE_LABELS[stage].label}</h2>
          {chapters.filter((c) => c.stage === stage).map((c) => {
            const items = lessons.filter((l) => l.chapter === c.number);
            const done = items.filter((l) => progress.completed[l.slug]).length;
            return (
              <div key={c.number} id={`ch-${c.number}`} className="chapter">
                <div className="chapter-head">
                  <span className="chapter-no">第{c.number}章</span>
                  <span className="chapter-count">{done}/{items.length}</span>
                </div>
                <h3>{c.title}</h3>
                <p className="chapter-goal">🎯 {c.goal}</p>
                <div className="progressbar"><div style={{ width: `${(done / items.length) * 100}%` }} /></div>
                <ul className="toc">
                  {items.map((l) => (
                    <li key={l.slug} className={next?.slug === l.slug ? "current" : ""}>
                      <Link href={`/lessons/${l.slug}/`}>
                        <span className="check">{progress.completed[l.slug] ? "✅" : next?.slug === l.slug ? "▶️" : "⬜"}</span>
                        <span className="toc-label">{l.label}</span>
                        <span className="toc-title">{l.title}</span>
                        <span className="toc-min">{l.minutes}分</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}
