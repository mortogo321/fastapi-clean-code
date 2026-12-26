import { expect, test } from "bun:test";

import { safeNextPath } from "@/lib/session";

test.each(["/data", "/data/users?page=2", "/"])("goes to %s after the login", (path) => {
  expect(safeNextPath(path)).toBe(path);
});

test.each([
  undefined,
  null,
  "",
  "data",
  "https://evil.example/",
  "javascript:alert(1)",
  // Browsers read all of these as an address of another site
  "//evil.example/",
  "/\\evil.example/",
  "/\t/evil.example/",
  "/..//evil.example/",
  "/.//evil.example/",
  "/%2e%2e//evil.example/",
  "/data/..//evil.example/",
])("goes to the dashboard instead of %p", (path) => {
  expect(safeNextPath(path)).toBe("/dashboard");
});
