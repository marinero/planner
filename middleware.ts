import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { PLANNER_COOKIE, readPlannerSession } from "@/lib/planner-session";

export async function middleware(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  if (!host.startsWith("planner.marinero.art")) return NextResponse.next();

  const secret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "";
  const session = await readPlannerSession(request.cookies.get(PLANNER_COOKIE)?.value, secret);
  if (session) return NextResponse.next();

  const proto = request.headers.get("x-forwarded-proto") ?? "https";
  const returnTo = `${proto}://${host}${request.nextUrl.pathname}${request.nextUrl.search}`;
  const sso = new URL("https://marinero.art/api/planner-sso");
  sso.searchParams.set("return", returnTo);
  return NextResponse.redirect(sso);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
