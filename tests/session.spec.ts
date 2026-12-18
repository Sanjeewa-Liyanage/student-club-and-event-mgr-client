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
const studentProfile = {
  registration_number: "CL-123",
  full_name: "Sam Test",
  faculty: "Computing",
  degree_programme: "Software Engineering",
  academic_year: 2,
  phone_number: "0771234567",
};
let role = "STUDENT";
const fixture = {
  id: 2,
  username: "river",
  email: "river@example.org",
  first_name: "",
  last_name: "",
  full_name: "",
  role: "STUDENT",
  is_staff: false,
  is_active: true,
  last_login: null,
  date_joined: "2026-01-01T00:00:00Z",
};
let lastQuery = new URLSearchParams();
let target = { ...fixture };
let writes: unknown[] = [];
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
  if (req.url?.startsWith("/auth/users/")) {
    if (!req.headers.authorization?.endsWith("freshAccess")) return send(401);
    if (role !== "ADMIN") return send(403);
    const url = new URL(req.url, "http://localhost");
    const own = { ...fixture, id: 1, username: "sam", role };
    if (url.pathname === "/auth/users/") {
      if (req.method === "POST") {
        writes.push(b);
        target = { ...fixture, ...b };
        return send(201, { id: 2 });
      }
      lastQuery = url.searchParams;
      const page = Number(url.searchParams.get("page")),
        page_size = Number(url.searchParams.get("page_size"));
      return res.end(
        JSON.stringify({
          success: true,
          data: [page === 1 ? own : target],
          meta: {
            pagination: {
              page,
              page_size,
              count:
                url.searchParams.get("is_active") === "true"
                  ? 17
                  : url.searchParams.get("is_active") === "false"
                    ? 4
                    : 21,
              total_pages: Math.ceil(21 / page_size),
            },
          },
        }),
      );
    }
    if (url.pathname === "/auth/users/1/") return send(200, own);
    if (url.pathname !== "/auth/users/2/") return send(404);
    if (req.method === "PATCH") {
      writes.push(b);
      if (b.email === "taken@example.org")
        return send(400, { email: ["Already used"] });
      Object.assign(target, b);
    }
    if (req.method === "DELETE") {
      writes.push(raw);
      target.is_active = false;
    }
    return send(200, target);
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
        {
          id: 1,
          role,
          is_staff: role === "COORDINATOR",
          profile: role === "STUDENT" ? studentProfile : null,
          date_joined: fixture.date_joined,
          full_name: "Sam Test",
          username: "sam",
          email: "sam@example.org",
        },
      );
    case "/auth/token/refresh/":
      count++;
      return send(invalid ? 401 : 200, { access: token("freshAccess") });
    case "/auth/change-password/":
      if (b.old_password !== "correct")
        return send(400, { old_password: ["Wrong password"] });
      return res.end(JSON.stringify({ success: true, data: null }));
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
  role = "STUDENT";
  target = { ...fixture };
  writes = [];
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
    await expect(page.getByText("Student dashboard")).toBeVisible();
    await expect(page.getByText("Manage users")).toHaveCount(0);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.getByText("0771234567")).toBeVisible();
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
  await page.context().clearCookies({ name: /access$/ });
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/login/);
  expect(count).toBe(2);
});
async function signIn(page: import("@playwright/test").Page) {
  await page.locator("#username").fill("sam");
  await page.locator("#password").fill("correct");
  await page.getByRole("button", { name: "Sign in" }).click();
}
for (const denied of ["STUDENT", "COORDINATOR"])
  test(denied + " denied", async ({ page }) => {
    role = denied;
    await page.goto("/admin");
    await expect(page).toHaveURL(/login\?next=/);
    await signIn(page);
    await expect(page.getByText("Access denied.")).toBeVisible();
    await page.getByText("Return to dashboard").click();
    await expect(page.getByText("Welcome, Sam Test")).toBeVisible();
    await expect(page.getByText("Manage users")).toHaveCount(0);
    expect((await page.request.get("/api/admin/users")).status()).toBe(403);
    await page.goto("/admin/users/new");
    await expect(page.getByText("Access denied.")).toBeVisible();
    expect(count).toBe(1);
  });
for (const width of [390, 1366])
  test("admin " + width, async ({ page }) => {
    role = "ADMIN";
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/login");
    await signIn(page);
    await expect(page.getByText("Admin dashboard")).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Inactive accounts/ }),
    ).toContainText("4");
    await expect(
      page.getByRole("link", { name: /Active accounts/ }),
    ).toContainText("17");
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByText("Manage users").click();
    await expect(page.getByText("Never")).toBeVisible();
    await page.getByLabel("Rows per page").selectOption("50");
    await expect(page).toHaveURL(/page_size=50/);
    await page.getByLabel("Rows per page").selectOption("20");
    await page.getByLabel("View sam").click();
    await expect(page.getByText(/cannot change your own/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Deactivate account" }),
    ).toHaveCount(0);
    await page.getByText("Back to users").click();
    await page.getByText("Next", { exact: true }).click();
    await page.getByLabel("View river").click();
    await expect(page.locator("nav [aria-current=page]")).toHaveText(
      "Manage users",
    );
    await expect(page.getByRole("heading", { name: "river" })).toBeVisible();
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const email = page.getByLabel("Email");
    await email.fill("taken@example.org");
    await page.getByText("Save changes").click();
    await expect(page.getByText("Already used")).toBeVisible();
    await email.fill("new@example.org");
    await page.getByText("Save changes").click();
    await expect(page.getByText("Account fields saved.")).toBeVisible();
    await page.getByRole("button", { name: "Deactivate account" }).click();
    await page.getByText("Cancel").click();
    expect(writes).toHaveLength(2);
    for (const [label, done] of [
      ["Grant Django staff access", "Django staff access updated."],
      ["Deactivate account", "Account deactivated."],
      ["Reactivate account", "Account reactivated."],
    ]) {
      await page.getByRole("button", { name: label }).click();
      await page.getByText("Confirm").click();
      await expect(page.getByText(done)).toBeVisible();
    }
    expect(writes).toEqual([
      { email: "taken@example.org" },
      { email: "new@example.org" },
      { is_staff: true },
      "",
      { is_active: true },
    ]);
    await page.goBack();
    await expect(page).toHaveURL(/page=2&page_size=20/);
    await expect(page.getByText("new@example.org")).toBeVisible();
    await page.goto("/admin/users/999");
    await expect(page.getByText("User not found")).toBeVisible();
    await page.getByText("Back to users").click();
    await expect(page.locator("nav [aria-current=page]")).toHaveText(
      "Manage users",
    );
    await page.getByText("Sign out").click();
    await page.waitForURL("**/");
    await page.goBack();
    await expect(page).toHaveURL(/login/);
  });
test("admin BFF guards", async ({ page }) => {
  role = "ADMIN";
  await page.goto("/login");
  await signIn(page);
  await page.getByText("Manage users").click();
  await expect(page.getByLabel("View sam")).toBeVisible();
  const api = "/api/admin/users";
  expect((await page.request.delete(api + "/2")).status()).toBe(403);
  const headers = {
    origin: "http://localhost:3417",
    "x-csrf-token": (await (await page.request.get("/api/session/csrf")).json())
      .token,
  };
  expect((await page.request.delete(api + "/1", { headers })).status()).toBe(
    403,
  );
  expect(
    (
      await page.request.patch(api + "/2", {
        headers,
        data: { role: "UNKNOWN" },
      })
    ).status(),
  ).toBe(400);
  for (const data of [{ role: "STUDENT" }, { is_staff: true }])
    expect(
      (await page.request.patch(api + "/1", { headers, data })).status(),
    ).toBe(403);
  expect((await page.request.get(api + "?page_size=101")).status()).toBe(400);
  invalid = true;
  await page.context().clearCookies({ name: /access$/ });
  await page.goto("/admin/users/2");
  await expect(page).toHaveURL(/login\?next=/);
  expect(writes).toHaveLength(0);
});
test("password errors and immediate local invalidation", async ({
  page,
  context,
}) => {
  await page.goto("/account/change-password");
  await signIn(page);
  await page.locator("#old_password").fill("bad");
  await page.locator("#new_password").fill("replacement");
  await page.locator("#new_password_confirm").fill("replacement");
  const submit = page.getByRole("button", { name: "Change password" });
  await submit.click();
  await expect(page.getByText("Wrong password")).toBeVisible();
  await page.locator("#old_password").fill("correct");
  await submit.click();
  await expect(
    page.getByText("Password changed. Sign in again."),
  ).toBeVisible();
  expect(
    (await context.cookies()).filter((c) => /access|refresh/.test(c.name)),
  ).toHaveLength(0);
  expect(count).toBe(1);
});
for (const type of ["STUDENT", "ADMIN", "COORDINATOR"])
  test("create " + type, async ({ page }) => {
    role = "ADMIN";
    await page.goto("/admin/users/new");
    await signIn(page);
    await expect(page.locator("nav [aria-current=page]")).toHaveText(
      "Create user",
    );
    await page.locator("#full_name").fill("River Kaya");
    await page
      .getByRole("combobox", { name: "Role", exact: true })
      .selectOption(type);
    for (const [k, v] of Object.entries({
      username: "river",
      email: "river@example.org",
      password: "disposable",
      password_confirm: "disposable",
      ...(type === "STUDENT"
        ? {
            academic_year: "2",
            phone_number: "077",
            registration_number: "CL-1",
            degree_programme: "Music",
            faculty: "Arts",
          }
        : {}),
    }))
      await page.locator("#" + k).fill(v);
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(page.getByRole("heading", { name: "river" })).toBeVisible();
    expect(writes[0]).toMatchObject({ role: type, is_active: true });
    if (type === "STUDENT")
      expect(writes[0]).toMatchObject({
        profile: {
          full_name: "River Kaya",
          academic_year: 2,
          phone_number: "077",
        },
      });
    else expect(writes[0]).not.toHaveProperty("profile");
    expect(writes[0]).not.toHaveProperty("is_staff");
  });
test("directory filters, role confirmation and revocation", async ({
  page,
}) => {
  role = "ADMIN";
  await page.goto("/admin/users");
  await signIn(page);
  await page.getByLabel("Search users").fill("river");
  await expect(page).toHaveURL(/search=river/);
  await page
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption("STUDENT");
  await expect(page).toHaveURL(/role=STUDENT/);
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("false");
  await expect(page).toHaveURL(/is_active=false/);
  await page.getByText("Next", { exact: true }).click();
  await page.getByLabel("View river").click();
  expect(Object.fromEntries(lastQuery)).toMatchObject({
    page: "2",
    role: "STUDENT",
    is_active: "false",
    search: "river",
  });
  await page.getByLabel("Application role").selectOption("COORDINATOR");
  await page.getByRole("button", { name: "Change role" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "STUDENT to COORDINATOR",
  );
  await page.getByText("Confirm").click();
  await expect(page.getByText("Role updated.")).toBeVisible();
  expect(writes).toEqual([{ role: "COORDINATOR" }]);
  await page.getByRole("button", { name: "Deactivate account" }).click();
  role = "COORDINATOR";
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText("Access denied.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await page.request.get("/api/admin/users/2")).status()).toBe(403);
});
test("unknown roles fail closed and retain logout", async ({ page }) => {
  role = "UNKNOWN";
  await page.goto("/login");
  await signIn(page);
  await expect(page.getByText("Access denied.")).toBeVisible();
  expect((await page.request.get("/api/session/me")).status()).toBe(403);
  expect((await page.request.get("/api/admin/users")).status()).toBe(403);
  await page.getByText("Sign out").click();
  await page.waitForURL("**/");
});
