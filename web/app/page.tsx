import { getAllLessons, toMeta } from "@/lib/lessons";
import HomeDashboard from "@/components/HomeDashboard";

export default function HomePage() {
  const lessons = getAllLessons().map(toMeta);
  return <HomeDashboard lessons={lessons} />;
}
