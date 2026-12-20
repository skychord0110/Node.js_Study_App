import { describe, expect, it } from "vitest";
import { getAllLessons } from "./lessons";
import { TRACK_LABELS } from "./types";

describe("教材ファイル", () => {
  const lessons = getAllLessons();
  it("全レッスンが読み込め、必須項目がそろっている", () => {
    expect(lessons.length).toBeGreaterThan(0);
    for (const l of lessons) {
      expect(l.title, l.slug).toBeTruthy();
      expect(Object.keys(TRACK_LABELS), l.slug).toContain(l.track);
      expect(l.quiz.length, l.slug).toBeGreaterThan(0);
      for (const q of l.quiz) {
        expect(q.choices.length).toBeGreaterThanOrEqual(2);
        expect(q.explanation).toBeTruthy();
      }
    }
  });
  it("order が重複していない", () => {
    const orders = lessons.map((l) => l.order);
    expect(new Set(orders).size).toBe(orders.length);
  });
});
