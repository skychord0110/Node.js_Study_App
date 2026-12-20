import { getAllLessons, getChapters, toMeta } from "@/lib/lessons";
import CurriculumView from "@/components/CurriculumView";

export const metadata = { title: "目次 | Node.js 通勤ラーニング" };

export default function CurriculumPage() {
  return <CurriculumView chapters={getChapters()} lessons={getAllLessons().map(toMeta)} />;
}
