import { describe, expect, it } from "vitest";
import {
  addDays, completeLesson, dueReviews, emptyProgress, jstDate, lessonStatus, nextLessonIndex, recordAnswer,
  recordChapterTest, streak, REVIEW_INTERVALS,
} from "./progress";

describe("jstDate", () => {
  it("UTC 15:00 は JST の翌日になる", () => {
    expect(jstDate(new Date("2026-12-20T15:00:00Z"))).toBe("2026-12-21");
    expect(jstDate(new Date("2026-12-20T14:59:59Z"))).toBe("2026-12-20");
  });
});

describe("addDays", () => {
  it("月またぎ・年またぎ", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("streak", () => {
  it("今日まで3日連続", () => {
    const p = { ...emptyProgress(), studyDays: ["2026-12-18", "2026-12-19", "2026-12-20"] };
    expect(streak(p, "2026-12-20")).toBe(3);
  });
  it("今日まだ学習していなくても昨日まで続いていれば維持", () => {
    const p = { ...emptyProgress(), studyDays: ["2026-12-18", "2026-12-19"] };
    expect(streak(p, "2026-12-20")).toBe(2);
  });
  it("2日空いたら0", () => {
    const p = { ...emptyProgress(), studyDays: ["2026-12-17"] };
    expect(streak(p, "2026-12-20")).toBe(0);
  });
});

describe("recordAnswer（間隔反復）", () => {
  const today = "2026-12-20";
  it("初見で正解なら復習リストに入らない", () => {
    const p = recordAnswer(emptyProgress(), "a#0", true, today);
    expect(p.reviews).toEqual({});
    expect(p.studyDays).toEqual([today]);
  });
  it("間違えると翌日に復習、正解するたびに間隔が伸び、最後は習得済み", () => {
    let p = recordAnswer(emptyProgress(), "a#0", false, today);
    expect(p.reviews["a#0"]).toEqual({ box: 0, due: "2026-12-21" });
    expect(dueReviews(p, today)).toEqual([]);
    expect(dueReviews(p, "2026-12-21")).toEqual(["a#0"]);

    let day = "2026-12-21";
    for (let box = 1; box < REVIEW_INTERVALS.length; box++) {
      p = recordAnswer(p, "a#0", true, day);
      expect(p.reviews["a#0"]).toEqual({ box, due: addDays(day, REVIEW_INTERVALS[box]) });
      day = p.reviews["a#0"].due;
    }
    p = recordAnswer(p, "a#0", true, day);
    expect(p.reviews["a#0"]).toBeUndefined();
  });
  it("復習中に間違えたら箱0に戻る", () => {
    let p = recordAnswer(emptyProgress(), "a#0", false, today);
    p = recordAnswer(p, "a#0", true, "2026-12-21");
    p = recordAnswer(p, "a#0", false, "2026-12-24");
    expect(p.reviews["a#0"]).toEqual({ box: 0, due: "2026-12-25" });
  });
});

describe("completeLesson", () => {
  it("最初の完了日を保持する", () => {
    let p = completeLesson(emptyProgress(), "x", "2026-12-20");
    p = completeLesson(p, "x", "2026-12-21");
    expect(p.completed.x).toBe("2026-12-20");
    expect(p.studyDays).toEqual(["2026-12-20", "2026-12-21"]);
  });
});

describe("lessonStatus（順番どおりの解放と習得度）", () => {
  const lessons = [
    { slug: "a", questionIds: ["a#0", "a#1"] },
    { slug: "b", questionIds: ["b#0"] },
    { slug: "c", questionIds: ["c#0"] },
  ];
  const today = "2026-12-21";

  it("最初のレッスンだけ開いていて、他はロック", () => {
    const p = emptyProgress();
    expect(lessons.map((_, i) => lessonStatus(p, lessons, i))).toEqual(["new", "locked", "locked"]);
  });

  it("前のレッスンを終えると次が開く", () => {
    const p = completeLesson(emptyProgress(), "a", today);
    expect(lessons.map((_, i) => lessonStatus(p, lessons, i))).toEqual(["mastered", "new", "locked"]);
    expect(nextLessonIndex(p, lessons)).toBe(1);
  });

  it("間違えた問題が残っていると学習中、復習で正解すると習得", () => {
    let p = recordAnswer(emptyProgress(), "a#1", false, today);
    p = completeLesson(p, "a", today);
    expect(lessonStatus(p, lessons, 0)).toBe("learning");
    p = recordAnswer(p, "a#1", true, "2026-12-22");
    expect(lessonStatus(p, lessons, 0)).toBe("mastered");
  });

  it("自由モードならロックしない", () => {
    const p = { ...emptyProgress(), freeOrder: true };
    expect(lessonStatus(p, lessons, 2)).toBe("new");
  });
});

describe("recordChapterTest", () => {
  it("80%以上で合格日を記録し、最高点を保持する", () => {
    let p = recordChapterTest(emptyProgress(), 1, 7, 10, "2026-12-21");
    expect(p.chapterTests[1]).toEqual({ best: 0.7, passedAt: undefined });
    p = recordChapterTest(p, 1, 8, 10, "2026-12-22");
    expect(p.chapterTests[1]).toEqual({ best: 0.8, passedAt: "2026-12-22" });
    p = recordChapterTest(p, 1, 5, 10, "2026-12-23");
    expect(p.chapterTests[1]).toEqual({ best: 0.8, passedAt: "2026-12-22" });
  });
});
