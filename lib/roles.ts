export const PLAN_EDITOR_EMAIL = "monia.ru@gmail.com";

export function canEditPlans(email: string | null | undefined) {
  return (email ?? "").trim().toLowerCase() === PLAN_EDITOR_EMAIL;
}

export function userRoleLabel(email: string | null | undefined) {
  return canEditPlans(email) ? "Администратор" : "Пользователь";
}

export function canBlockUser(
  actor: { id: string; admin: boolean } | null | undefined,
  target: { id: string; email: string },
) {
  if (!actor?.admin) return false;
  if (actor.id === target.id) return false;
  if (canEditPlans(target.email)) return false;
  return true;
}

export function assignableUsers<T extends { blocked?: boolean }>(users: T[]) {
  return users.filter((user) => !user.blocked);
}
