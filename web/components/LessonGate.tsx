"use client";
import { ChevronRight, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { lessonStatus } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";
import type { LessonMeta } from "@/lib/types";

/** 順番どおりモードで、前のレッスンが終わっていなければ案内を出す（読むことはできる） */
export default function LessonGate({ lessons, index, children }: { lessons: LessonMeta[]; index: number; children: React.ReactNode }) {
  const { progress, ready } = useProgress();
  const [force, setForce] = useState(false);
  if (!ready || force || lessonStatus(progress, lessons, index) !== "locked") return <>{children}</>;

  const nextIndex = lessons.findIndex((l) => !progress.completed[l.slug]);
  const next = lessons[nextIndex];
  return (
    <div className="gate">
      <p className="gate-title"><Lock size={18} /> このレッスンは、前のレッスンの知識を使います</p>
      {next && (
        <Link className="cta" href={`/lessons/${next.slug}/`}>先に {next.label} {next.title} へ <ChevronRight size={18} /></Link>
      )}
      <button className="link-button" onClick={() => setForce(true)}>このまま読む</button>
    </div>
  );
}
