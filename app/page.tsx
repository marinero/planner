import { redirect } from "next/navigation";
import { getNavigation } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let projectId: string | null = null;
  try {
    const nav = await getNavigation();
    projectId = nav.flatMap((space) => space.projects)[0]?.id ?? null;
  } catch {
    return (
      <main className="p-8">
        Не удалось открыть базу planner. Контейнер marinero_postgres должен быть запущен, а база создана командой npm run db:setup.
      </main>
    );
  }
  if (!projectId) {
    return <main className="p-8">В базе planner пока нет проектов.</main>;
  }
  redirect(`/projects/${projectId}`);
}
