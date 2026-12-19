import { AppShell } from "@/components/app-shell";
import { UserChip } from "@/components/user-chip";
import { isPlannerAdmin } from "@/lib/access";
import { currentPlannerUser } from "@/lib/current-user";
import { getNavigation, getTeams, getUsers } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const session = await currentPlannerUser();
  const admin = isPlannerAdmin(session);
  const [nav, teams, users] = await Promise.all([
    getNavigation(session ? { id: session.id, admin } : null),
    getTeams(),
    getUsers(),
  ]);
  const roleLabel = session ? (admin ? "Администратор" : "Пользователь") : "";

  return (
    <AppShell nav={nav} teams={teams} users={users} title="Профиль" user={<UserChip />} storageUser={session?.email} canEdit={admin} signedIn={Boolean(session)}>
      <div className="h-full overflow-auto bg-stone-50">
        <div className="mx-auto max-w-2xl space-y-6 px-6 py-10">
          <div>
            <h2 className="text-3xl font-semibold">Профиль</h2>
            <p className="text-stone-500">Управление вашим аккаунтом</p>
          </div>
          <section className="rounded-xl border border-stone-200 bg-white p-6">
            <h3 className="font-medium">Личные данные</h3>
            <dl className="mt-4 space-y-4 text-sm">
              <div>
                <dt className="text-stone-500">Email</dt>
                <dd className="mt-1 rounded-md bg-stone-100 px-3 py-2">{session?.email}</dd>
              </div>
              <div>
                <dt className="text-stone-500">Отображаемое имя</dt>
                <dd className="mt-1 rounded-md bg-stone-100 px-3 py-2">{session?.name}</dd>
              </div>
              {session?.username ? (
                <div>
                  <dt className="text-stone-500">Имя пользователя</dt>
                  <dd className="mt-1 rounded-md bg-stone-100 px-3 py-2">{session.username}</dd>
                </div>
              ) : null}
              {roleLabel ? (
                <div>
                  <dt className="font-medium text-stone-800">Роль</dt>
                  <dd className="text-stone-500">{roleLabel}</dd>
                </div>
              ) : null}
            </dl>
          </section>
          <form action="/api/logout" method="post">
            <button type="submit" className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white">
              Выйти из аккаунта
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
