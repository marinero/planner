import Link from "next/link";
import { currentPlannerUser } from "@/lib/current-user";

export async function UserChip() {
  const session = await currentPlannerUser();
  if (!session) return null;

  return (
    <Link href="/profile" className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-1 text-stone-800 hover:bg-stone-100">
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-none stroke-stone-500 stroke-2">
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5 19.2c1.4-3 3.8-4.4 7-4.4s5.6 1.4 7 4.4" strokeLinecap="round" />
      </svg>
      <span className="text-sm font-semibold uppercase tracking-wide">{session.name}</span>
    </Link>
  );
}
