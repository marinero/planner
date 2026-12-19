import { describe, expect, it } from "vitest";
import { assignableUsers, canBlockUser, canEditPlans, userRoleLabel } from "@/lib/roles";

describe("roles", () => {
  it("marks the planner editor as administrator", () => {
    expect(canEditPlans("monia.ru@gmail.com")).toBe(true);
    expect(canEditPlans("Monia.RU@gmail.com")).toBe(true);
    expect(userRoleLabel("monia.ru@gmail.com")).toBe("Администратор");
  });

  it("marks everyone else as a regular user", () => {
    expect(canEditPlans("stanislav.one@example.com")).toBe(false);
    expect(userRoleLabel("stanislav.one@example.com")).toBe("Пользователь");
    expect(userRoleLabel("")).toBe("Пользователь");
  });
});

describe("canBlockUser", () => {
  const admin = { id: "admin-1", admin: true };
  const user = { id: "user-1", email: "user@example.com" };

  it("lets an administrator block another user", () => {
    expect(canBlockUser(admin, user)).toBe(true);
  });

  it("does not let an administrator block themselves or the planner admin", () => {
    expect(canBlockUser(admin, { id: "admin-1", email: "user@example.com" })).toBe(false);
    expect(canBlockUser(admin, { id: "admin-2", email: "monia.ru@gmail.com" })).toBe(false);
  });

  it("does not let a regular user block anyone", () => {
    expect(canBlockUser({ id: "user-1", admin: false }, user)).toBe(false);
    expect(canBlockUser(null, user)).toBe(false);
  });
});

describe("assignableUsers", () => {
  it("hides blocked users from assignment lists", () => {
    const users = [
      { id: "1", name: "Stanislav Manchinskii", email: "one@example.com", blocked: false },
      { id: "2", name: "Stanislav Manchinskii", email: "two@example.com", blocked: true },
    ];
    expect(assignableUsers(users).map((user) => user.email)).toEqual(["one@example.com"]);
  });
});
