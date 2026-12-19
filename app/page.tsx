import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { UserChip } from "@/components/user-chip";
import { currentAccount } from "@/lib/access";
import { getNavigation, getTeams, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const account = await currentAccount();
  let nav;
  try {
    nav = await getNavigation(account);
  } catch {
    return (
      <main className="p-8">
        Не удалось открыть базу planner. Контейнер marinero_postgres должен быть запущен, а база создана командой npm run db:setup.
      </main>
    );
  }
  const projectId = nav.flatMap((space) => space.projects)[0]?.id ?? null;
  if (projectId) redirect(`/projects/${projectId}`);
  if (!account) return <main className="p-8">В базе planner пока нет проектов.</main>;

  const [teams, users] = await Promise.all([getTeams(), getUsers()]);
  return (
    <AppShell nav={nav} teams={teams} users={users} title="Planner" user={<UserChip />} storageUser={account.email} canEdit={account.admin} signedIn>
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-stone-500">
        {nav.length === 0
          ? "Создайте пространство кнопкой + в списке Spaces."
          : "Откройте меню пространства и создайте проект."}
      </div>
    </AppShell>
  );
}
