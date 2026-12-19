import type { Metadata } from "next";
import { currentPlannerUser } from "@/lib/current-user";
import "./globals.css";

export const metadata: Metadata = {
  title: "Planner",
  description: "Проекты, Гант и документы задач",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let blocked = false;
  try {
    blocked = Boolean((await currentPlannerUser())?.blocked);
  } catch {
    blocked = false;
  }

  return (
    <html lang="ru">
      <body>
        {blocked ? (
          <main className="flex min-h-screen items-center justify-center bg-stone-50 p-8 text-center">
            <div className="max-w-md space-y-4">
              <h1 className="text-2xl font-semibold text-stone-900">Аккаунт заблокирован</h1>
              <p className="text-sm text-stone-500">Доступ к Planner закрыт. Обратитесь к администратору.</p>
              <form action="/api/logout" method="post">
                <button type="submit" className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white">
                  Выйти
                </button>
              </form>
            </div>
          </main>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
