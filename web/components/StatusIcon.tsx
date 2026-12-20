import type { LessonStatus } from "@/lib/progress";

const ICONS: Record<LessonStatus, { icon: string; label: string }> = {
  locked: { icon: "🔒", label: "前のレッスンを終えると開きます" },
  new: { icon: "⬜", label: "未学習" },
  learning: { icon: "🟡", label: "学習済み（復習待ちの問題あり）" },
  mastered: { icon: "✅", label: "習得" },
};

export function StatusIcon({ status, current }: { status: LessonStatus; current?: boolean }) {
  const { icon, label } = current && status === "new" ? { icon: "▶️", label: "次はここ" } : ICONS[status];
  return <span className="check" title={label} aria-label={label}>{icon}</span>;
}

export function StatusLegend() {
  return (
    <p className="legend">
      ▶️ 次はここ　✅ 習得　🟡 復習待ちあり　⬜ 未学習　🔒 ロック中　🏅 章末テスト合格
    </p>
  );
}
