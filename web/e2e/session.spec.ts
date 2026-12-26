import {
  expect,
  getCookie,
  newCredentials,
  register,
  sessionCookies,
  signIn,
  submitLogin,
  test,
} from "./fixtures";

test("keeps the tokens in httpOnly, SameSite=Lax cookies", async ({ page, context, account }) => {
  await signIn(page, account);

  const cookies = await sessionCookies(context);
  expect(cookies.map((cookie) => cookie.name).sort()).toEqual(["access_token", "refresh_token"]);
  for (const cookie of cookies) {
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain("token");

  // Each cookie lapses with its JWT, so the access cookie goes long before the refresh cookie.
  const access = await getCookie(context, "access_token");
  const refresh = await getCookie(context, "refresh_token");
  expect(access.expires).toBeGreaterThan(Date.now() / 1000);
  expect(access.expires).toBeLessThan(refresh.expires);
});

test("renews an expired access token from the refresh cookie", async ({
  page,
  context,
  api,
  account,
}) => {
  await signIn(page, account);
  const oldRefresh = (await getCookie(context, "refresh_token")).value;

  // Once the access cookie expires, the browser stops sending it.
  await context.clearCookies({ name: "access_token" });
  await page.goto("/data");

  await expect(page.getByRole("heading", { name: "Data", exact: true })).toBeVisible();
  await getCookie(context, "access_token");
  expect((await getCookie(context, "refresh_token")).value).not.toBe(oldRefresh);

  // The pair was rotated: replaying the old refresh token fails.
  const replay = await api.post("users/refresh-token", { data: { refresh_token: oldRefresh } });
  expect(replay.status()).toBe(401);
});

test("renews an expired access token after a click on a link", async ({
  page,
  context,
  account,
}) => {
  await signIn(page, account);
  await context.clearCookies({ name: "access_token" });

  await page.getByRole("link", { name: "Data", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Data", exact: true })).toBeVisible();
  await expect(page).toHaveURL("/data");
});

test("renews the session once for requests at the same moment", async ({
  page,
  context,
  request,
  account,
}) => {
  await signIn(page, account);
  const refresh = (await getCookie(context, "refresh_token")).value;

  // Like tabs that the browser opens again: all of them only have the old refresh cookie.
  const visit = () =>
    request.get("/dashboard", {
      headers: { Cookie: `refresh_token=${refresh}` },
      maxRedirects: 0,
    });
  const responses = await Promise.all(Array.from({ length: 5 }, visit));
  responses.push(await visit());

  expect(responses.map((response) => response.status())).toEqual(Array(6).fill(200));
  const tokens = responses.map(
    (response) => response.headers()["set-cookie"]?.match(/refresh_token=([^;]+)/)?.[1],
  );
  expect(new Set(tokens).size).toBe(1);
  expect(tokens[0]).not.toBe(refresh);
});

test("signs out after the access token has expired", async ({ page, context, account }) => {
  await signIn(page, account);
  await context.clearCookies({ name: "access_token" });

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  expect(await sessionCookies(context)).toEqual([]);
});

test("the forms of a second tab still work after the first one has signed in or out", async ({
  page,
  context,
  api,
  account,
}) => {
  const second = await context.newPage();
  await second.goto("/login");
  await signIn(page, account);

  const other = await register(api, newCredentials());
  await submitLogin(second, other);
  await expect(second).toHaveURL("/dashboard");
  await expect(second.getByText(other.email)).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/login");
  await second.getByRole("button", { name: "Sign out" }).click();
  await expect(second).toHaveURL("/login");
  expect(await sessionCookies(context)).toEqual([]);
});

test("a link to /session/expired does not end a session that still works", async ({
  page,
  account,
}) => {
  await signIn(page, account);
  await page.goto("/session/expired");
  await expect(page).toHaveURL("/dashboard");
  await expect(page.getByText(account.email)).toBeVisible();
});

test("sends a session revoked elsewhere back to the login page", async ({
  page,
  context,
  api,
  account,
}) => {
  await signIn(page, account);
  const refresh = (await getCookie(context, "refresh_token")).value;
  const logout = await api.post("users/logout", { data: { refresh_token: refresh } });
  expect(logout.status()).toBe(204);

  // The access cookie is still there, but the API no longer accepts its token.
  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login");
  expect(await sessionCookies(context)).toEqual([]);
});

test("signs the browser out when the refresh token is rejected", async ({
  page,
  context,
  api,
  account,
}) => {
  await signIn(page, account);
  const refresh = (await getCookie(context, "refresh_token")).value;
  await api.post("users/logout", { data: { refresh_token: refresh } });
  await context.clearCookies({ name: "access_token" });

  await page.goto("/dashboard");
  await expect(page).toHaveURL("/login?next=%2Fdashboard");
  expect(await sessionCookies(context)).toEqual([]);
});
