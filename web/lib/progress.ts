// 学習進捗（端末内 localStorage に保存）。
// ロジックは純粋関数にしてテストしやすくし、保存処理は最後の数関数に分けている。

export type ReviewItem = {
  /** Leitner 方式の箱番号。0 = 間違えたばかり。大きいほど間隔が空く */
  box: number;
  /** 次に復習する日（YYYY-MM-DD, JST） */
  due: string;
};

export type Progress = {
  version: 1;
  /** レッスン slug → 完了日 */
  completed: Record<string, string>;
  /** 問題 id → 復習予定 */
  reviews: Record<string, ReviewItem>;
  /** 学習した日（YYYY-MM-DD, JST, 昇順・重複なし） */
  studyDays: string[];
};

/** 箱番号ごとの次回復習までの日数。最後の箱で正解したら「習得済み」として復習リストから外す */
export const REVIEW_INTERVALS = [1, 3, 7, 14];

export const emptyProgress = (): Progress => ({
  version: 1,
  completed: {},
  reviews: {},
  studyDays: [],
});

/** JST の日付文字列 YYYY-MM-DD */
export function jstDate(d: Date = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(d);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function markStudied(p: Progress, today: string): Progress {
  if (p.studyDays.includes(today)) return p;
  return { ...p, studyDays: [...p.studyDays, today].sort() };
}

/** 今日 or 昨日まで続いている連続学習日数 */
export function streak(p: Progress, today: string): number {
  const days = new Set(p.studyDays);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let count = 0;
  while (days.has(cursor)) {
    count++;
    cursor = addDays(cursor, -1);
  }
  return count;
}

/** クイズの解答結果を反映する */
export function recordAnswer(p: Progress, questionId: string, correct: boolean, today: string): Progress {
  const reviews = { ...p.reviews };
  const current = reviews[questionId];
  if (!correct) {
    // 間違えたら箱0に戻して、明日もう一度
    reviews[questionId] = { box: 0, due: addDays(today, REVIEW_INTERVALS[0]) };
  } else if (current) {
    const nextBox = current.box + 1;
    if (nextBox >= REVIEW_INTERVALS.length) {
      delete reviews[questionId]; // 習得済み
    } else {
      reviews[questionId] = { box: nextBox, due: addDays(today, REVIEW_INTERVALS[nextBox]) };
    }
  }
  // 初見で正解した問題は復習リストに入れない
  return markStudied({ ...p, reviews }, today);
}

export function completeLesson(p: Progress, slug: string, today: string): Progress {
  return markStudied({ ...p, completed: { ...p.completed, [slug]: p.completed[slug] ?? today } }, today);
}

/** 今日までに復習期限が来ている問題 id */
export function dueReviews(p: Progress, today: string): string[] {
  return Object.entries(p.reviews)
    .filter(([, r]) => r.due <= today)
    .sort(([, a], [, b]) => a.due.localeCompare(b.due))
    .map(([id]) => id);
}

// ---- ここから下はブラウザの localStorage に依存する部分 ----

const KEY = "nodejs-learning-progress";

export function loadProgress(): Progress {
  if (typeof window === "undefined") return emptyProgress();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return emptyProgress();
    const parsed = JSON.parse(raw) as Progress;
    return { ...emptyProgress(), ...parsed };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(p: Progress): void {
  window.localStorage.setItem(KEY, JSON.stringify(p));
  window.dispatchEvent(new Event("progress-updated"));
}

export function updateProgress(fn: (p: Progress) => Progress): Progress {
  const next = fn(loadProgress());
  saveProgress(next);
  return next;
}
