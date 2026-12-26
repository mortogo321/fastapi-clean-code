import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { ApiError } from "./api";
import { ACCESS_COOKIE } from "./session";

/**
 * Runs an authenticated API call with the access token from the session cookie.
 * Server Components cannot write cookies, so a rejected token is handed to the
 * /session/expired route handler, which clears them and sends the user to /login.
 */
export async function withSession<T>(call: (token: string) => Promise<T>): Promise<T> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) redirect("/login");

  try {
    return await call(token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/session/expired");
    throw error;
  }
}

/** Shows the not-found page for an unknown model or record (404), or an impossible page (422). */
export function orNotFound(error: unknown): never {
  if (error instanceof ApiError && [404, 422].includes(error.status)) notFound();
  throw error;
}
