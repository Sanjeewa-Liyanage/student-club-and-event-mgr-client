import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
let googleId = "",
  hasPassword = true;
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
let ownDetails = { username: "sam", email: "sam@example.org" };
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
let record: typeof studentProfile | null = { ...studentProfile };
let linked = false,
  removed = false,
  inconsistent = false;
let calls: unknown[] = [];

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

  if (req.url?.startsWith("/profiles/")) {
    if (!req.headers.authorization?.endsWith("freshAccess")) return send(401);
    calls.push([req.method, req.url, raw ? b : null]);
    const url = new URL(req.url, "http://localhost");
    const user_id = role === "ADMIN" ? 2 : 1;
    const saved = () => ({ ...record, user_id, id: 17 });
    if (url.pathname === "/profiles/") {
      if (req.method === "GET") {
        const page = Number(url.searchParams.get("page"));
        return res.end(
          JSON.stringify({
            success: true,
            data: record
              ? [
                  page === 1
                    ? {
                        ...saved(),
                        id: 18,
                        user_id: 3,
                        full_name: "Another student",
                      }
                    : saved(),
                ]
              : [],
            meta: {
              pagination: {
                page,
                page_size: 20,
                total_pages: record ? 2 : 0,
                count: record ? 21 : 0,
              },
            },
          }),
        );
      }
      if (req.method !== "POST") return send(405);
      if (record)
        return send(400, { user_id: ["Student already has a profile."] });
      if (b.registration_number === "dup")
        return send(400, { registration_number: ["Already registered."] });
      if (role === "ADMIN" && b.user_id !== 2)
        return send(400, { user_id: ["Invalid student."] });
      const fields = { ...b };
      delete fields.user_id;
      record = fields;
      return send(201, saved());
    }
    if (url.pathname !== "/profiles/17/" || !record) return send(404);
    if (req.method === "PATCH") Object.assign(record, b);
    if (req.method === "DELETE") {
      record = null;
      return res.end(
        JSON.stringify({ success: true, data: null, message: "Deleted" }),
      );
    }
    return send(200, saved());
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
          data:
            removed && page !== 1
              ? []
              : page === 1 && lastQuery.get("role") !== "STUDENT"
                ? [
                    own,
                    {
                      ...own,
                      id: 3,
                      email: "alex@example.org",
                      username: "alex",
                    },
                  ]
                : [target],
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
    if (removed || url.pathname !== "/auth/users/2/") return send(404);
    if (req.method === "PATCH") {
      calls.push([req.method, req.url, b]);
      writes.push(b);
      if (b.email === "taken@example.org")
        return send(400, { email: ["Already used"] });
      Object.assign(target, b);
    }
    if (req.method === "DELETE") {
      calls.push([req.method, req.url, raw]);
      if (!linked) {
        removed = true;
        res.writeHead(204);
        return res.end();
      }
      target.is_active = false;
    }
    return send(200, target);
  }
  switch (req.url) {
    case "/auth/verify-otp/":
    case "/auth/forgot-password/":
    case "/auth/reset-password/":
      if (req.headers.authorization || req.method !== "POST") return send(403);
      writes.push(b);
      if (status === 429) res.setHeader("Retry-After", "7");
      if (status !== 200) return send(status);
      if (req.url.includes("verify-otp") && b.otp === "000000")
        return send(200, {});
      if (req.url.includes("verify-otp") && b.otp === "111111")
        return send(200, { reset_token: "!".repeat(43) });
      if (req.url.includes("verify-otp"))
        return b.otp === "012345"
          ? send(200, { reset_token: "a".repeat(43), private_field: true })
          : send(400);
      if (req.url.includes("reset-password")) {
        if (b.reset_token !== "a".repeat(43)) return send(400);
        if (b.new_password === "weak")
          return send(400, { new_password: ["Too common."] });
      }
      return res.end(
        JSON.stringify({
          success: true,
          data: null,
          message: "Request processed.",
        }),
      );
    case "/auth/google/":
      if (req.method === "GET") return send(200, { client_id: googleId });
      if (req.headers.authorization || req.method !== "POST") return send(403);
      writes.push(b);
      if (b.credential === "conflict") return send(409);
      if (b.profile?.registration_number === "dup")
        return send(400, {
          profile: { registration_number: ["Number already registered."] },
        });
      if (b.credential === "first-time" && !b.profile)
        return send(202, {
          email: "sam@example.org",
          full_name: "Sam Test",
          access: token("private"),
        });
      if (b.credential !== "returning" && b.credential !== "first-time")
        return send(401);
      hasPassword = false;
      return send(200, {
        access: token("freshAccess"),
        refresh: token("refresh"),
      });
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
      if (req.method === "PATCH") {
        if (!req.headers.authorization?.endsWith("freshAccess"))
          return send(401);
        if (b.email && b.current_password !== "correct")
          return send(400, {
            current_password: ["Check your current password."],
          });
        if (b.username) ownDetails.username = b.username;
        if (b.email) ownDetails.email = b.email;
      }
      return send(
        req.headers.authorization?.endsWith("freshAccess") ? 200 : 401,
        {
          id: 1,
          role,
          has_password: hasPassword,
          is_staff: role === "COORDINATOR",
          profile_id: role === "STUDENT" && record && !inconsistent ? 17 : null,
          profile: role === "STUDENT" ? record : null,
          date_joined: fixture.date_joined,
          full_name:
            role === "STUDENT" ? (record?.full_name ?? " ") : "Sam Test",
          ...ownDetails,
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
const googleScript = "https://accounts.google.com/gsi/client";
const googleButton = (page: BrowserPage) =>
  page.getByRole("button", { name: "Continue with Google" });
async function mockGoogle(page: BrowserPage, ...credentials: string[]) {
  googleId = "mock.apps.googleusercontent.com";
  await page.route(googleScript, (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `
 const attempts=${JSON.stringify(credentials)};
 window.google={accounts:{id:{
 initialize(config){this.config=config},
 renderButton(el,options){
 const btn=document.createElement("button");
 btn.dataset.options=JSON.stringify(options);
 btn.dataset.client=this.config.client_id;
 btn.textContent="Continue with Google";
 btn.onclick=()=>{const credential=attempts.shift();if(credential)this.config.callback({credential})};
 el.appendChild(btn);
 }
 }}};
 `,
    }),
  );
}
for (const path of ["/login", "/register"])
  for (const credential of ["first-time", "returning"]) {
    test("Google " + credential + " on " + path, async ({ page, context }) => {
      await page.setViewportSize({ width: 320, height: 850 });
      await mockGoogle(page, credential);
      await page.goto(path);
      const button = googleButton(page);
      await expect(button).toHaveCount(1);
      await expect(button).toHaveAttribute("data-client", googleId);
      expect(
        JSON.parse((await button.getAttribute("data-options"))!),
      ).toMatchObject({
        type: "standard",
        locale: "en",
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
      });
      await expect(
        page.getByText(
          path === "/register"
            ? "or register with email"
            : "or sign in with email",
        ),
      ).toBeVisible();
      expect(await page.evaluate(() => document.body.scrollWidth)).toBe(320);
      const response = () =>
        page.waitForResponse(
          (r) =>
            r.url().endsWith("/api/session/google") &&
            r.request().method() === "POST",
        );
      let successBody: unknown;
      await page.route("**/api/session/google", async (route) => {
        if (route.request().method() !== "POST") return route.continue();
        const upstream = await route.fetch();
        if (upstream.status() === 200) successBody = await upstream.json();
        await route.fulfill({ response: upstream });
      });
      let result = response();
      await button.click();
      const profile = {
        ...studentProfile,
        registration_number: "00123",
        full_name: "Sam Silva",
      };
      if (credential === "first-time") {
        const hints = await result;
        expect(hints.status()).toBe(202);
        expect(await hints.json()).toEqual({
          email: "sam@example.org",
          full_name: "Sam Test",
        });
        await expect(
          page.getByText("Complete your student profile"),
        ).toBeVisible();
        await expect(page.getByText(/sam@example.org/)).toBeVisible();
        await expect(
          page.locator("#email,#username,#password,.authDivider"),
        ).toHaveCount(0);
        await expect(button).toHaveCount(0);
        await expect(page.locator("#full_name")).toHaveValue("Sam Test");
        for (const [field, value] of Object.entries(profile))
          await page.locator("#" + field).fill(String(value));
        await page.locator("#registration_number").fill("dup");
        await page.getByText("Finish registration").click();
        await expect(
          page.getByText("Number already registered."),
        ).toBeVisible();
        await expect(page.locator("#phone_number")).toHaveValue(
          profile.phone_number,
        );
        await page
          .locator("#registration_number")
          .fill(profile.registration_number);
        result = response();
        await page.getByText("Finish registration").click();
      }
      const success = await result;
      expect(success.status()).toBe(200);
      expect(success.headers()["cache-control"]).toContain("no-store");
      expect(successBody).toEqual({ success: true });
      await expect(page).toHaveURL(/dashboard$/);
      await page.getByRole("link", { name: "My account", exact: true }).click();
      await expect(
        page.getByText(/Manage your password in your Google Account/),
      ).toBeVisible();
      await expect(page.getByText("Change password")).toHaveCount(0);
      expect(writes.at(-1)).toEqual(
        credential === "first-time" ? { credential, profile } : { credential },
      );
      expect(
        (await context.cookies()).filter(
          (c) => /access|refresh/.test(c.name) && c.httpOnly,
        ),
      ).toHaveLength(2);
    });
  }
test("Google chooser cancellation, profile cancellation and expiry", async ({
  page,
}) => {
  await page.clock.install();
  await mockGoogle(page, "", "first-time", "first-time", "returning");
  await page.goto("/login");
  const button = googleButton(page);
  await button.click();
  await expect(page.locator("#password")).toBeEnabled();
  expect(writes).toEqual([]);
  await button.click();
  await page.getByText("Cancel").click();
  await expect(button).toHaveCount(1);
  await button.click();
  await expect(page.getByText("Finish registration")).toBeVisible();
  await page.clock.fastForward(301000);
  await expect(page.getByText(/sign-in expired/)).toBeVisible();
  await expect(button).toHaveCount(1);
  await expect(page.locator('script[src="' + googleScript + '"]')).toHaveCount(
    1,
  );
  await button.click();
  await expect(page).toHaveURL(/dashboard$/);
});
test("Google conflict and invalid credential allow retry", async ({ page }) => {
  await mockGoogle(page, "conflict", "invalid", "returning");
  await page.goto("/register");
  const button = googleButton(page);
  await button.click();
  await expect(page.getByText(/original method/)).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to sign in" }),
  ).toHaveAttribute("href", "/login");
  await button.click();
  await expect(page.getByText(/was rejected/)).toBeVisible();
  await button.click();
  await expect(page).toHaveURL(/dashboard$/);
});
for (const configured of [false, true])
  test(
    configured ? "Google script unavailable" : "Google configuration blank",
    async ({ page }) => {
      googleId = configured ? "mock.apps.googleusercontent.com" : "  ";
      let requests = 0;
      await page.route(googleScript, (route) => {
        requests++;
        return route.abort();
      });
      await page.goto("/login");
      if (configured)
        await expect(
          page.getByText(/Google sign-in is unavailable/),
        ).toBeVisible();
      await expect(page.locator(".authDivider")).toHaveCount(0);
      await signIn(page);
      await expect(page).toHaveURL(/dashboard$/);
      expect(requests).toBe(configured ? 1 : 0);
    },
  );

test.beforeEach(() => {
  ownDetails = { username: "sam", email: "sam@example.org" };
  googleId = "";
  hasPassword = true;
  role = "STUDENT";
  target = { ...fixture };
  writes = [];
  calls = [];
  record = { ...studentProfile };
  linked = false;
  removed = false;
  inconsistent = false;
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
    await expect(
      page.getByRole("heading", { name: "Upcoming events" }),
    ).toBeVisible();
    await expect(page.getByText("Student dashboard")).toBeVisible();
    await expect(page.getByText("Manage users")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Student profile" }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Register for Creative Campus Workshop" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Register for Creative Campus Workshop" })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Cancel registration for Creative Campus Workshop",
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByRole("link", { name: "My account", exact: true }).click();
    await expect(page.getByText("0771234567")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Student profile" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Overview" }).click();
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Upcoming events" }),
    ).toBeVisible();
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
    await expect(
      page.getByRole("heading", { name: "Upcoming events" }),
    ).toBeVisible();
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
    await expect(page.getByLabel("View alex")).toBeVisible();
    await expect(page.locator("tbody")).not.toContainText("sam");
    await expect(page.getByLabel("View sam")).toHaveCount(0);
    await page.goto("/admin/users/1");
    await expect(page.getByText(/cannot change your own/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Deactivate account" }),
    ).toHaveCount(0);
    await page.getByText("Back to users").click();
    await page.getByText("Next", { exact: true }).click();
    const view = page.getByLabel("View river");
    await expect(view.locator("svg")).toBeVisible();
    await expect(view).toHaveText("");
    await view.click();
    await expect(
      page.getByRole("button", { name: /Django staff access/ }),
    ).toHaveCount(0);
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
      { is_active: false },
      { is_active: true },
    ]);
    expect(calls.slice(-2)).toEqual([
      ["PATCH", "/auth/users/2/", { is_active: false }],
      ["PATCH", "/auth/users/2/", { is_active: true }],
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
  await expect(page.getByLabel("View alex")).toBeVisible();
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
    page.getByText("Password changed. Sign in with your new password."),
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

const email = "student@example.org";
const secret = " Example-Only-28!x ";
for (const width of [390, 1366])
  test("email recovery " + width, async ({ page, context, baseURL }) => {
    await page.setViewportSize({ width, height: 850 });
    await context.addCookies(
      ["access", "refresh"].map((key) => ({
        name: "__Host-clubsync-" + key,
        value: "stale",
        url: baseURL!.replace("http:", "https:") + "/",
        secure: true,
        httpOnly: true,
      })),
    );
    const sessions = async () =>
      (await context.cookies()).filter((c) => /access|refresh/.test(c.name));
    await page.goto("/login");
    await page.getByText("Forgot password?").click();
    await page.locator("#email").fill(" " + email + " ");
    await page.getByText("Send code", { exact: true }).click();
    await expect(page.getByText(/eligible account/)).toBeVisible();
    expect(writes).toEqual([{ email }]);
    await expect(page.getByRole("button", { name: /Resend/ })).toBeDisabled();
    expect(await sessions()).toHaveLength(2);
    const otp = page.locator("#otp");
    await otp.fill("123456");
    const verify = page.getByRole("button", { name: "Verify code" });
    await expect(page.locator("#new_password")).toHaveCount(0);
    await verify.click();
    await expect(page.getByText("Invalid or expired code")).toBeVisible();
    await expect(otp).toBeFocused();
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.evaluate(() => navigator.clipboard.writeText("012345"));
    await otp.selectText();
    await otp.press("Control+v");
    await expect(otp).toHaveValue("012345");
    await expect(page.locator("#new_password")).toHaveCount(0);
    await verify.click();
    const submit = page.getByRole("button", { name: "Reset password" });
    await page.locator("#new_password").fill("weak");
    expect(writes.at(-1)).toEqual({ email, otp: "012345" });
    await page.locator("#new_password_confirm").fill("different");
    await submit.click();
    await expect(page.getByText("Passwords must match.")).toBeVisible();
    expect(writes).toHaveLength(3);
    await page.locator("#new_password_confirm").fill("weak");
    await submit.click();
    await expect(page.getByText("Too common.")).toBeVisible();
    expect(await sessions()).toHaveLength(2);
    await page.locator("#new_password").fill(secret);
    await page.locator("#new_password_confirm").fill(secret);
    await submit.click();
    await expect(page).toHaveURL(/login\?changed=1$/);
    await expect(
      page.getByText(/Sign in with your new password/),
    ).toBeVisible();
    expect(writes.at(-1)).toEqual({
      email,
      reset_token: "a".repeat(43),
      new_password: secret,
      new_password_confirm: secret,
    });
    expect(await sessions()).toHaveLength(0);
  });
test("existing code, resend and throttling", async ({ page }) => {
  await page.clock.install();
  await page.goto("/forgot-password");
  await page.locator("#email").fill(email);
  await page.getByText("I already have a code").click();
  await page.locator("#otp").fill("000001");
  expect(writes).toHaveLength(0);
  const resend = page.getByRole("button", { name: /Resend/ });
  status = 503;
  await resend.click();
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
  status = 429;
  await resend.click();
  await expect(resend).toContainText("7s");
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(8000);
  status = 200;
  await resend.click();
  await expect(page.locator("#otp")).toHaveValue("");
  await expect(resend).toBeDisabled();
  await page.clock.fastForward(61000);
  await expect(resend).toBeEnabled();
  await page.locator("#otp").fill("012345");
  await page.getByText("Change email").click();
  await page.getByText("I already have a code").click();
  await expect(page.locator("#otp")).toHaveValue("");
});
test("recovery request guards", async ({ request, baseURL }) => {
  const { token } = await (await request.get("/api/session/csrf")).json();
  for (const action of ["forgot-password", "verify-otp", "reset-password"]) {
    const url = "/api/session/" + action;
    for (const headers of [
      { origin: baseURL!, "x-csrf-token": "" },
      { origin: "https://other.example", "x-csrf-token": token },
    ]) {
      expect(
        (await request.post(url, { headers, data: { email } })).status(),
      ).toBe(403);
    }
    const headers = { origin: baseURL!, "x-csrf-token": token };
    const data =
      action === "verify-otp"
        ? { email, otp: "012345" }
        : {
            email,
            reset_token: "a".repeat(43),
            new_password: secret,
            new_password_confirm: secret,
          };
    const result = await request.post(url, {
      headers,
      data: { ...data, role: "ADMIN" },
    });
    expect(result.status()).toBe(200);
    if (action === "verify-otp")
      expect(await result.json()).toEqual({ reset_token: "a".repeat(43) });
    expect(result.headers()["cache-control"]).toContain("no-store");
    expect(writes.at(-1)).toEqual(
      action === "forgot-password" ? { email } : data,
    );
  }
});

test("verification rejects malformed responses and expires in memory", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/forgot-password");
  await page.locator("#email").fill(email);
  await page.getByText("I already have a code").click();
  const otp = page.locator("#otp");
  const verify = page.getByRole("button", { name: "Verify code" });
  for (const code of ["000000", "111111"]) {
    await otp.fill(code);
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/verify-otp"),
    );
    await verify.click();
    expect((await response).status()).toBe(502);
    await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
    await expect(page.locator('[autocomplete="new-password"]')).toHaveCount(0);
  }
  await otp.fill("012345");
  await verify.click();
  await expect(page.locator("#new_password")).toBeVisible();
  await expect(otp).toHaveCount(0);
  await page.clock.fastForward(300001);
  await expect(page.getByText(/Verification expired/)).toBeVisible();
  await expect(page.locator("#email")).toHaveValue(email);
  await expect(page.locator("#new_password")).toHaveCount(0);
  await page.getByText("I already have a code").click();
  await otp.fill("012345");
  await verify.click();
  await page.locator("#new_password").fill(secret);
  await page.locator("#new_password_confirm").fill(secret);
  status = 400;
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText(/Verification expired/)).toBeVisible();
  await expect(page.locator("#email")).toBeVisible();
  await expect(page.locator("#new_password")).toHaveCount(0);
});

type BrowserPage = import("@playwright/test").Page;
async function sessionHeaders(page: BrowserPage) {
  return {
    origin: "http://localhost:3417",
    "x-csrf-token": (await (await page.request.get("/api/session/csrf")).json())
      .token,
  };
}
async function fillProfile(page: BrowserPage) {
  for (const [key, value] of Object.entries(studentProfile))
    await page.locator("#" + key).fill(String(value));
}
for (const width of [390, 1366]) {
  test("student profile creation and update " + width, async ({ page }) => {
    record = null;
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/login");
    await signIn(page);
    await expect(
      page.getByRole("heading", { name: "Upcoming events" }),
    ).toBeVisible();
    await page.getByRole("link", { name: "My account", exact: true }).click();
    await page.getByText("Create profile").click();
    await fillProfile(page);
    await page.locator("#registration_number").fill("dup");
    await page.getByText("Save profile").click();
    await expect(page.getByText("Already registered.")).toBeVisible();
    await expect(page.locator("#phone_number")).toHaveValue(
      studentProfile.phone_number,
    );
    await page.locator("#registration_number").fill("00012");
    await page.getByText("Save profile").click();
    await expect(page.getByText("Edit profile")).toBeVisible();
    expect(calls.at(-1)).toEqual([
      "POST",
      "/profiles/",
      { ...studentProfile, registration_number: "00012" },
    ]);
    await page.getByText("Edit profile").click();
    await page.locator("#full_name").fill("Sam Silva");
    await page.getByText("Save profile").click();
    await expect(page.locator("#profile").getByText("Sam Silva")).toBeVisible();
    expect(calls.at(-1)).toEqual([
      "PATCH",
      "/profiles/17/",
      { full_name: "Sam Silva" },
    ]);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.getByText("Delete profile")).toHaveCount(0);
    expect(
      (
        await page.request.delete("/api/profiles/17", {
          headers: await sessionHeaders(page),
        })
      ).status(),
    ).toBe(403);
    expect(calls).toHaveLength(3);
    expect((await page.request.get("/api/session/me")).status()).toBe(200);
  });
  test("admin profiles " + width, async ({ page }) => {
    role = "ADMIN";
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/login");
    await signIn(page);
    await page.getByRole("link", { name: "Student profiles" }).click();
    await page.getByText("Next", { exact: true }).click();
    await page.getByLabel("View profile for Sam Test").click();
    await expect(page.getByText("View account #2")).toHaveAttribute(
      "href",
      "/admin/users/2",
    );
    expect(calls).toEqual([
      ["GET", "/profiles/?page=1&page_size=20", null],
      ["GET", "/profiles/?page=2&page_size=20", null],
      ["GET", "/profiles/17/", null],
    ]);
    await page.getByText("Edit profile").click();
    await page.locator("#academic_year").fill("3");
    await page.getByText("Save profile").click();
    await expect(page.getByText("Another student")).toBeVisible();
    expect(calls).toContainEqual([
      "PATCH",
      "/profiles/17/",
      { academic_year: 3 },
    ]);
    await page.getByText("Next", { exact: true }).click();
    await page.getByLabel("View profile for Sam Test").click();
    await page.getByText("Delete profile", { exact: true }).click();
    await page.getByText("Confirm deletion").click();
    await expect(page.getByText("No student profiles found.")).toBeVisible();
    expect(calls).toContainEqual(["DELETE", "/profiles/17/", null]);
    await page.getByText("Create profile").click();
    await page.getByLabel("Student account").selectOption("2");
    expect(lastQuery.get("role")).toBe("STUDENT");
    await fillProfile(page);
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.getByText("Save profile").click();
    await expect(page.getByText("Another student")).toBeVisible();
    expect(calls).toContainEqual([
      "POST",
      "/profiles/",
      { ...studentProfile, user_id: 2 },
    ]);
    await page.getByText("Create profile").click();
    await page.getByLabel("Student account").selectOption("2");
    await fillProfile(page);
    await page.getByText("Save profile").click();
    await expect(
      page.getByText("Student already has a profile."),
    ).toBeVisible();
  });
}
test("profile ownership and malformed writes", async ({ page }) => {
  await page.goto("/login");
  await signIn(page);
  await page.waitForURL("**/dashboard");
  const api = page.request,
    headers = await sessionHeaders(page);
  const url = "/api/profiles/17";
  expect((await api.get("/api/profiles")).status()).toBe(403);
  expect((await api.get("/api/profiles/1")).status()).toBe(403);
  expect((await api.delete(url)).status()).toBe(403);
  expect(
    (
      await api.delete(url, {
        headers: { ...headers, origin: "https://other.example" },
      })
    ).status(),
  ).toBe(403);
  expect((await api.delete("/api/profiles/1", { headers })).status()).toBe(403);
  for (const data of [
    {},
    { user_id: 1 },
    { role: "ADMIN" },
    { is_active: false },
    { unexpected: true },
    { academic_year: 1.5 },
    { faculty: "a".repeat(151) },
  ]) {
    expect((await api.patch(url, { headers, data })).status()).toBe(400);
  }
  expect(
    (
      await api.post("/api/profiles", {
        headers,
        data: { ...studentProfile, user_id: 1 },
      })
    ).status(),
  ).toBe(400);
  expect(calls).toEqual([]);
  expect((await api.get(url)).status()).toBe(200);
  inconsistent = true;
  const refreshed = page.waitForResponse(
    (r) => r.url().includes("/dashboard") && r.request().headers().rsc === "1",
  );
  await page.reload();
  await (await refreshed).finished();
  await expect(page.getByText(/out of sync/)).toBeVisible();
  await expect(page.getByText("Edit profile")).toHaveCount(0);
  inconsistent = false;
  await page.getByText("Retry").click();
  await expect(page.getByText("Edit profile")).toBeVisible();
});
test("coordinator cannot manage profiles", async ({ page }) => {
  role = "COORDINATOR";
  await page.goto("/login");
  await signIn(page);
  await page.waitForURL("**/dashboard");
  const headers = await sessionHeaders(page);
  await expect(page.getByText("Create profile")).toHaveCount(0);
  for (const path of ["/api/profiles", "/api/profiles/17"])
    expect((await page.request.get(path)).status()).toBe(403);
  expect(
    (
      await page.request.post("/api/profiles", {
        headers,
        data: studentProfile,
      })
    ).status(),
  ).toBe(403);
  await page.goto("/admin/profiles");
  await expect(page.getByText("Access denied.")).toBeVisible();
  expect(calls).toEqual([]);
});
for (const dependencies of [true, false])
  test(
    "explicit account deletion " +
      (dependencies ? "simulated linked records" : "bodyless 204"),
    async ({ page }) => {
      role = "ADMIN";
      linked = dependencies;
      await page.goto("/login");
      await signIn(page);
      await page.waitForURL("**/dashboard");
      const headers = await sessionHeaders(page);
      await page.goto("/admin/users/1");
      await expect(page.getByText(/cannot change your own/)).toBeVisible();
      await expect(page.getByText("Delete account")).toHaveCount(0);
      expect(
        (
          await page.request.post("/api/admin/users/1/delete", { headers })
        ).status(),
      ).toBe(403);
      expect(
        (await page.request.post("/api/admin/users/2/delete")).status(),
      ).toBe(403);
      await page.goto("/admin/users/2");
      const button = page.getByRole("button", { name: "Delete account" });
      await button.click();
      await expect(page.getByRole("dialog")).toContainText("@river");
      await page.getByText("Cancel").click();
      expect(calls).toHaveLength(0);
      await button.click();
      const response = page.waitForResponse((r) =>
        r.url().endsWith("/2/delete"),
      );
      await page.getByText("Confirm", { exact: true }).click();
      const r = await response;
      expect(r.status()).toBe(dependencies ? 200 : 204);
      expect(calls).toEqual([["DELETE", "/auth/users/2/", ""]]);
      if (dependencies) {
        await expect(
          page.getByText(/deactivated because linked records exist/),
        ).toBeVisible();
        await expect(page.getByText("Back to users (21)")).toBeVisible();
        await page.getByText("Reactivate account").click();
        await page.getByText("Confirm", { exact: true }).click();
        await expect(page.getByText("Account reactivated.")).toBeVisible();
        expect(calls.at(-1)).toEqual([
          "PATCH",
          "/auth/users/2/",
          { is_active: true },
        ]);
      } else {
        await expect(page).toHaveURL(/users\?page=/);
        await expect(
          page.getByText("Account permanently deleted."),
        ).toBeVisible();
        await expect(page.getByLabel("View river")).toHaveCount(0);
        expect((await page.request.get("/api/admin/users/2")).status()).toBe(
          404,
        );
      }
    },
  );

for (const current of ["ADMIN", "STUDENT", "COORDINATOR"])
  test("self edit without deletion " + current, async ({ page }) => {
    role = current;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/login");
    await signIn(page);
    await page.waitForURL("**/dashboard");
    await expect(page.locator("#account")).toHaveCount(0);
    await expect(page.getByText("Edit account details")).toHaveCount(0);
    await page.getByRole("link", { name: "My account", exact: true }).click();
    await expect(page).toHaveURL(/\/account$/);
    await expect(page.locator("nav [aria-current=page]")).toHaveText(
      "My account",
    );
    const card = page.locator("#account");
    await expect(card.getByText("Change password")).toBeVisible();
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await expect(page.getByRole("button", { name: /delete/i })).toHaveCount(0);
    await card.getByText("Edit account details").click();
    await card.getByLabel("Username").fill("discarded");
    await card.getByText("Cancel").click();
    await card.getByText("Edit account details").click();
    await expect(card.getByLabel("Username")).toHaveValue("sam");
    await card.getByLabel("Username").fill("renamed");
    await card.getByLabel("Email").fill("new@example.org");
    await card.getByLabel("Current password").fill("wrong");
    await card.getByText("Save changes").click();
    await expect(card.getByText("Check your current password.")).toBeVisible();
    await card.locator("#own-current_password").fill("correct");
    await card.getByText("Save changes").click();
    await expect(card.getByText("@renamed")).toBeVisible();
    await expect(card.getByText("new@example.org")).toBeVisible();
    const headers = await sessionHeaders(page);
    expect(
      (
        await page.request.patch("/api/session/me", {
          data: { username: "forged" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.patch("/api/session/me", {
          headers,
          data: { role: "ADMIN", id: 2 },
        })
      ).status(),
    ).toBe(400);
    expect(
      (await page.request.delete("/api/session/me", { headers })).status(),
    ).toBe(405);
    expect(
      (
        await page.request.post("/api/admin/users/1/delete", { headers })
      ).status(),
    ).toBe(403);
    if (current !== "ADMIN")
      expect(
        (
          await page.request.post("/api/admin/users/2/delete", { headers })
        ).status(),
      ).toBe(403);
  });
