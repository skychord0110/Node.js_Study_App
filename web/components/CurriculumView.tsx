"use client";
import { Award, Flag, Lock, Target } from "lucide-react";
import Link from "next/link";
import { lessonStatus, nextLessonIndex, PASS_RATE } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import { STAGE_LABELS, type Chapter, type LessonMeta, type Stage } from "@/lib/types";
import { StatusIcon, StatusLegend } from "./StatusIcon";

type Props = { chapters: Chapter[]; lessons: LessonMeta[] };

export default function CurriculumView({ chapters, lessons }: Props) {
  const { progress } = useProgress();
  const nextIndex = nextLessonIndex(progress, lessons);
  const totalMinutes = lessons.reduce((sum, l) => sum + l.minutes, 0);
  const stages = Object.keys(STAGE_LABELS) as Stage[];

  return (
    <>
      <h1>カリキュラム目次</h1>
      <p className="muted">
        全{chapters.length}章・{lessons.length}レッスン（合計 約{Math.round((totalMinutes / 60) * 10) / 10}時間）。
        1日2レッスンで約{Math.ceil(lessons.length / 2)}日。1から順番に進むと、前のレッスンの知識を使って次が理解できるように並んでいます。
      </p>

      <ol className="roadmap">
        {stages.map((s) => (
          <li key={s}>
            <strong>{STAGE_LABELS[s].label}</strong>
            <span>{STAGE_LABELS[s].desc}</span>
          </li>
        ))}
      </ol>

      <div className="howto">
        <strong>定着のしくみ</strong>
        <ol>
          <li>レッスンを読み、確認クイズに答える</li>
          <li>間違えた問題は翌日・3日後・7日後・14日後に「復習」で再出題</li>
          <li>章のレッスンを全部終えたら章末テスト（{PASS_RATE * 100}%で合格）</li>
        </ol>
      </div>
      <StatusLegend />

      {stages.map((stage) => (
        <section key={stage}>
          <h2 className="stage-title">{STAGE_LABELS[stage].label}</h2>
          {chapters.filter((c) => c.stage === stage).map((c) => {
            const items = lessons.map((l, i) => ({ l, i })).filter(({ l }) => l.chapter === c.number);
            const statuses = items.map(({ i }) => lessonStatus(progress, lessons, i));
            const mastered = statuses.filter((s) => s === "mastered").length;
            const allDone = items.every(({ l }) => progress.completed[l.slug]);
            const test = progress.chapterTests[c.number];
            return (
              <div key={c.number} id={`ch-${c.number}`} className="chapter">
                <div className="chapter-head">
                  <span className="chapter-no">第{c.number}章 {test?.passedAt && <Award size={16} className="st-award" />}</span>
                  <span className="chapter-count">習得 {mastered}/{items.length}</span>
                </div>
                <h3>{c.title}</h3>
                <p className="chapter-goal"><Target size={14} /> {c.goal}</p>
                <div className="progressbar"><div style={{ width: `${(mastered / items.length) * 100}%` }} /></div>
                <ul className="toc">
                  {items.map(({ l, i }, k) => (
                    <li key={l.slug} className={`${i === nextIndex ? "current" : ""} ${statuses[k] === "locked" ? "locked" : ""}`}>
                      <Link href={`/lessons/${l.slug}/`}>
                        <StatusIcon status={statuses[k]} current={i === nextIndex} />
                        <span className="toc-label">{l.label}</span>
                        <span className="toc-title">{l.title}</span>
                        <span className="toc-min">{l.minutes}分</span>
                      </Link>
                    </li>
                  ))}
                  <li className={`chapter-test-row ${allDone || progress.freeOrder ? "" : "locked"}`}>
                    <Link href={`/chapters/${c.number}/test/`}>
                      <span className={`check ${test?.passedAt ? "st-award" : allDone ? "st-current" : "st-locked"}`}>{test?.passedAt ? <Award size={18} /> : allDone ? <Flag size={18} /> : <Lock size={18} />}</span>
                      <span className="toc-label">{c.number}-T</span>
                      <span className="toc-title">章末テスト</span>
                      <span className="toc-min">{test ? `最高 ${Math.round(test.best * 100)}%` : ""}</span>
                    </Link>
                  </li>
                </ul>
              </div>
            );
          })}
        </section>
      ))}
    </>
  );
}
