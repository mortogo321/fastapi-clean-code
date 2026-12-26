import { expect, mock, test } from "bun:test";
import { NextRequest } from "next/server";

// Outside of Next.js, these two need a replacement
let jar: NextRequest["cookies"];
mock.module("server-only", () => ({}));
mock.module("next/headers", () => ({ cookies: async () => jar }));

const { proxy } = await import("@/proxy");
const { GET } = await import("@/app/session/expired/route");

/** Opens /session/expired while the API gives this answer to everything. Returns the cookies left. */
async function visit(cookie: string, status: number) {
  await using server = Bun.serve({ port: 0, fetch: () => Response.json({}, { status }) });
  process.env.API_URL = server.url.origin;

  const request = new NextRequest("http://localhost/session/expired", { headers: { cookie } });
  await proxy(request);
  jar = request.cookies;
  await expect(GET()).rejects.toMatchObject({ digest: expect.stringContaining(";/login;") });
  return jar.getAll().map(({ name }) => name);
}

test("keeps the refresh cookie if the API cannot renew the session now", async () => {
  expect(await visit("refresh_token=a", 503)).toEqual(["refresh_token"]);
});

test("clears both cookies if the API refuses the access token", async () => {
  expect(await visit("access_token=a; refresh_token=b", 401)).toEqual([]);
});
