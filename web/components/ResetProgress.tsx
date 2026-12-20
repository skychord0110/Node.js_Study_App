"use client";
import { emptyProgress, saveProgress } from "@/lib/progress";

export default function ResetProgress() {
  return (
    <button
      className="danger"
      onClick={() => {
        if (confirm("学習記録をすべて消去しますか？")) saveProgress(emptyProgress());
      }}
    >
      学習記録をリセット
    </button>
  );
}
