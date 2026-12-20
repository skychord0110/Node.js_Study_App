import { describe, expect, it } from "vitest";
import { getAllLessons, getChapters } from "./lessons";
import { STAGE_LABELS } from "./types";

describe("教材ファイル", () => {
  const lessons = getAllLessons();
  const chapters = getChapters();

  it("章の定義がそろっている", () => {
    expect(chapters.length).toBeGreaterThan(0);
    for (const c of chapters) {
      expect(c.title && c.goal, `第${c.number}章`).toBeTruthy();
      expect(Object.keys(STAGE_LABELS)).toContain(c.stage);
    }
  });

  it("全レッスンが読み込め、必須項目がそろっている", () => {
    for (const l of lessons) {
      expect(l.title, l.slug).toBeTruthy();
      expect(l.summary, l.slug).toBeTruthy();
      expect(l.goals.length, `${l.slug} の goals`).toBeGreaterThan(0);
      expect(l.keyPoints.length, `${l.slug} の keyPoints`).toBeGreaterThan(0);
      for (const t of [...l.goals, ...l.keyPoints]) expect(typeof t, `${l.slug}: ${JSON.stringify(t)}`).toBe("string");
      expect(chapters.map((c) => c.number), l.slug).toContain(l.chapter);
      expect(l.slug.startsWith(`${l.label}-`), `${l.slug} のファイル名と chapter/order が一致しない`).toBe(true);
      expect(l.quiz.length, l.slug).toBeGreaterThanOrEqual(2);
      for (const q of l.quiz) {
        expect(q.choices.length, q.id).toBeGreaterThanOrEqual(2);
        expect(q.explanation, q.id).toBeTruthy();
      }
    }
  });

  it("各章にレッスンがあり、章内の番号が 1 から連番", () => {
    for (const c of chapters) {
      const orders = lessons.filter((l) => l.chapter === c.number).map((l) => l.order);
      expect(orders.length, `第${c.number}章`).toBeGreaterThan(0);
      expect(orders, `第${c.number}章`).toEqual(orders.map((_, i) => i + 1));
    }
  });
});
