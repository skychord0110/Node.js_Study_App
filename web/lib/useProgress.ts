"use client";
import { useEffect, useState } from "react";
import { emptyProgress, jstDate, loadProgress, type Progress } from "./progress";

/** localStorage の進捗を読み、更新イベントで再描画する */
export function useProgress(): { progress: Progress; today: string; ready: boolean } {
  const [state, setState] = useState({ progress: emptyProgress(), today: "", ready: false });
  useEffect(() => {
    const refresh = () => setState({ progress: loadProgress(), today: jstDate(), ready: true });
    refresh();
    window.addEventListener("progress-updated", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("progress-updated", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return state;
}
