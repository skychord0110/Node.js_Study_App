import { Award, CircleCheck, CircleDot, Circle, CirclePlay, Lock } from "lucide-react";
import type { LessonStatus } from "@/lib/progress";

const ICONS: Record<LessonStatus, { Icon: typeof Circle; label: string; cls: string }> = {
  locked: { Icon: Lock, label: "前のレッスンを終えると開きます", cls: "st-locked" },
  new: { Icon: Circle, label: "未学習", cls: "st-new" },
  learning: { Icon: CircleDot, label: "学習済み（復習待ちの問題あり）", cls: "st-learning" },
  mastered: { Icon: CircleCheck, label: "習得", cls: "st-mastered" },
};

export function StatusIcon({ status, current }: { status: LessonStatus; current?: boolean }) {
  const { Icon, label, cls } =
    current && status === "new" ? { Icon: CirclePlay, label: "次はここ", cls: "st-current" } : ICONS[status];
  return (
    <span className={`check ${cls}`} title={label} aria-label={label}>
      <Icon size={18} strokeWidth={2} />
    </span>
  );
}

export function StatusLegend() {
  const items = [
    { Icon: CirclePlay, cls: "st-current", label: "次はここ" },
    { Icon: CircleCheck, cls: "st-mastered", label: "習得" },
    { Icon: CircleDot, cls: "st-learning", label: "復習待ちあり" },
    { Icon: Circle, cls: "st-new", label: "未学習" },
    { Icon: Lock, cls: "st-locked", label: "ロック中" },
    { Icon: Award, cls: "st-award", label: "章末テスト合格" },
  ];
  return (
    <p className="legend">
      {items.map(({ Icon, cls, label }) => (
        <span key={label} className={cls}><Icon size={14} /> {label}</span>
      ))}
    </p>
  );
}
