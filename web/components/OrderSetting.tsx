"use client";
import { updateProgress } from "@/lib/progress";
import { useProgress } from "@/lib/useProgress";

export default function OrderSetting() {
  const { progress, ready } = useProgress();
  if (!ready) return null;
  return (
    <label className="switch-row">
      <input
        type="checkbox"
        checked={!progress.freeOrder}
        onChange={(e) => updateProgress((p) => ({ ...p, freeOrder: !e.target.checked }))}
      />
      <span>
        <strong>順番どおりに進める（おすすめ）</strong>
        <small>前のレッスンを終えると次が開きます。オフにすると好きなレッスンから読めます。</small>
      </span>
    </label>
  );
}
