import { getAllLessons, getChapters, toMeta } from "@/lib/lessons";
import HomeDashboard from "@/components/HomeDashboard";

export default function HomePage() {
  return <HomeDashboard chapters={getChapters()} lessons={getAllLessons().map(toMeta)} />;
}
