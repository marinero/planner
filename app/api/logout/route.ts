import { NextResponse } from "next/server";
import { PLANNER_COOKIE } from "@/lib/planner-session";

export async function POST() {
  const response = NextResponse.redirect("https://marinero.art/api/planner-logout?return=https://planner.marinero.art/", 303);
  response.cookies.set(PLANNER_COOKIE, "", {
    domain: ".marinero.art",
    path: "/",
    maxAge: 0,
    secure: true,
    httpOnly: true,
    sameSite: "lax",
  });
  return response;
}
