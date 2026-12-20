import { AppShell } from "@/components/app-shell";
import { TodoBoard } from "@/components/todo-board";
import { UserChip } from "@/components/user-chip";
import { currentAccount } from "@/lib/access";
import { getNavigation, getTeams, getTodoItems, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function TodoPage() {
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
  const [teams, users, items] = await Promise.all([
    getTeams(),
    getUsers(),
    getTodoItems(nav.map((space) => space.id)),
  ]);
  const currentUser = account ? { id: account.id, name: account.name, email: account.email } : null;

  return (
    <AppShell nav={nav} teams={teams} users={users} title="To Do" user={<UserChip />} storageUser={account?.email} canEdit={account?.admin ?? false} signedIn={Boolean(account)}>
      <TodoBoard
        items={items}
        users={users}
        teams={teams}
        spaces={nav.map((space) => ({
          id: space.id,
          name: space.name,
          projects: space.projects.map((project) => ({ id: project.id, name: project.name })),
        }))}
        currentUser={currentUser}
        storageUser={account?.email}
      />
    </AppShell>
  );
}
