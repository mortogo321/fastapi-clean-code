import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiError, api } from "@/lib/api";
import { ACCESS_COOKIE, clearSessionCookies, REFRESH_COOKIE } from "@/lib/session";

/** Pages come here when the API refuses their token: only a route handler may clear cookies. */
export async function GET() {
  const jar = await cookies();
  const token = jar.get(ACCESS_COOKIE)?.value;
  // Another tab may have renewed the session by now, and anybody can link to this address.
  if (token && !(await isRefused(token))) redirect("/dashboard");
  // The proxy could not reach the API to renew the session, so the refresh token may still work.
  if (!token && jar.has(REFRESH_COOKIE)) redirect("/login");

  clearSessionCookies(jar);
  redirect("/login");
}

async function isRefused(token: string): Promise<boolean> {
  try {
    await api.profile(token);
    return false;
  } catch (error) {
    return error instanceof ApiError && error.status === 401;
  }
}
