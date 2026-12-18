import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
let status = 200,
  invalid = false,
  count = 0;
const token = (id: string) =>
  "secretJWT." +
  Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 }),
  ).toString("base64url") +
  "." +
  id;
const api = createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const b = JSON.parse(raw || "{}");
  function send(code: number, data: object = {}) {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({ success: code < 300, data, error: { details: data } }),
    );
  }
  switch (req.url) {
    case "/auth/token/":
      if (status === 503) return req.socket.destroy();
      return send(
        status !== 200
          ? status
          : b.password === "wrong"
            ? 401
            : ["sam", "sam@example.org"].includes(b.username)
              ? 200
              : 400,
        { access: token("first"), refresh: token("refresh") },
      );
    case "/auth/me/":
      return send(
        req.headers.authorization?.endsWith("freshAccess") ? 200 : 401,
        { full_name: "Sam Test", username: "sam", email: "sam@example.org" },
      );
    case "/auth/token/refresh/":
      count++;
      return send(invalid ? 401 : 200, { access: token("freshAccess") });
    case "/auth/register/":
      return send(
        b.profile.registration_number === "dup"
          ? 400
          : b.profile.academic_year === 1 &&
              b.profile.phone_number === "077" &&
              !b.role
            ? 201
            : 422,
        { profile: { registration_number: ["Duplicate"] } },
      );
    default:
      send(404);
  }
});
test.beforeAll(async () => {
  await new Promise<void>((resolve) => api.listen(3418, "127.0.0.1", resolve));
});
test.afterAll(() => {
  api.close();
});
test.beforeEach(() => {
  status = 200;
  invalid = false;
  count = 0;
});
for (const width of [390, 1366])
  test("navigation and session " + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/login/);
    await page.goto("/");
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByText("Sign in").click();
    await page
      .locator("#username")
      .fill(width === 390 ? "sam" : "sam@example.org");
    await page.locator("#password").fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("form [role=alert]")).toContainText("Incorrect");
    await page.locator("#password").fill("correct");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Welcome, Sam Test")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Welcome, Sam Test")).toBeVisible();
    expect(count).toBe(1);
    const cookies = (await context.cookies()).filter(
      (c) => !c.name.endsWith("csrf"),
    );
    expect(cookies).toHaveLength(2);
    for (const c of cookies)
      expect(c).toMatchObject({
        path: "/",
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      });
    expect(
      (await page.content()) +
        (await page.evaluate(async () =>
          JSON.stringify([
            localStorage,
            sessionStorage,
            document.cookie,
            await (await fetch("/api/session/me")).text(),
          ]),
        )),
    ).not.toContain("secretJWT");
    await page.getByText("Sign out").click();
    await page.waitForURL("**/");
    await page.goBack();
    await expect(page.getByText("Welcome, Sam Test")).toHaveCount(0);
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/login/);
  });
test("registration", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Create a student account").click();
  for (const [k, v] of Object.entries({
    username: "sam",
    email: "sam@example.org",
    password: "pass",
    password_confirm: "pass",
    full_name: "Sam Test",
    registration_number: "dup",
    faculty: "Arts",
    degree_programme: "Music",
    academic_year: "1",
    phone_number: "077",
  }))
    await page.locator("#" + k).fill(v);
  const submit = page.getByRole("button", { name: "Create account" });
  await submit.click();
  await expect(page.locator("#registration_number")).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await page.locator("#registration_number").fill("new");
  await submit.click();
  await expect(page.getByText(/Account created/)).toBeVisible();
});
test("origin, failure handling and invalid refresh", async ({ page }) => {
  await page.goto("/login");
  const csrf = await page.evaluate(
    async () => (await (await fetch("/api/session/csrf")).json()).token,
  );
  const login = (origin = "http://localhost:3417") =>
    page.request.post("/api/session/login", {
      headers: { origin, "x-csrf-token": csrf },
      data: { username: "sam", password: "pass" },
    });
  expect((await login("https://example.org")).status()).toBe(403);
  for (status of [403, 429, 503, 200]) {
    const r = await login();
    expect(r.status()).toBe(status);
    expect(await r.text()).not.toContain("secretJWT");
  }
  invalid = true;
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  expect(count).toBe(1);
});
