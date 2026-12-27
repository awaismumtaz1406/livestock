import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";

async function verificationMail(email) {
  const dir = path.resolve("../backend/.mail");
  for (const file of await readdir(dir)) {
    const message = await readFile(path.join(dir, file), "utf8").catch(() => "");
    if (!message.startsWith("To: " + email + "\n")) continue;
    await unlink(path.join(dir, file));
    return { code: message.match(/Verification code: ([0-9]{6})/)[1], link: message.match(/http:\/\/127\.0\.0\.1:4173\/verify-email#token=[a-f0-9]+/)[0] };
  }
  throw new Error("Missing local verification email");
}

test("signup, verify, log in, reload private profile and log out", async ({ page, browser }) => {
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  const heading = name => page.getByRole("heading", { level: 1, name });
  const button = name => page.getByRole("button", { name, exact: true });
  async function layout() {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(v => v.id)).toEqual([]);
  }
  await page.goto("/?listing=012345678901234567890123");
  await expect(heading("Log in")).toBeVisible();
  await expect(page.locator("article")).toHaveCount(0);
  await page.locator("header").getByRole("link", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/signup\?listing=[a-f0-9]{24}$/);
  await page.getByLabel("Email address").fill(email);
  await layout();
  await button("Send verification link").click();
  await expect(heading("Check your email")).toBeVisible();
  await expect(button("Resend verification link")).toBeDisabled();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.goto((await verificationMail(email)).link);
  await expect(page).toHaveURL(/\/verify-email$/);
  await page.getByLabel("Full name").fill("Test Farmer");
  await page.getByLabel("Account type").selectOption("seller");
  await page.locator("#password").fill("short");
  await expect(page.getByText(/Add 10 more characters/)).toBeVisible();
  await page.locator("#password").fill(password);
  await layout();
  await button("Verify and create account").click();
  await expect(heading("Log in")).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue(email);
  await page.locator("#password").fill("mistyped");
  await button("Log in").click();
  await expect(page.getByRole("alert")).toContainText("Check your email and password");
  await page.locator("#password").fill(password);
  await button("Log in").click();
  await expect(heading("My account")).toBeVisible();
  await page.reload();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText("Seller", { exact: true })).toBeVisible();
  const guest = await browser.newPage();
  await guest.goto(page.url());
  await expect(guest.getByRole("heading", { name: "Log in" })).toBeVisible();
  await expect(guest.getByText(email)).toHaveCount(0);
  await guest.close();
  await button("Log out").click();
  await expect(heading("Log in")).toBeVisible();
  await page.goto("/account");
  await expect(heading("Log in")).toBeVisible();
});

test("signup with a code while resend is cooling down", async ({ page }) => {
  const email = randomUUID() + "@example.com";
  await page.goto("/signup");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Send verification link" }).click();
  await page.getByText("Enter verification code").click();
  const { code, link } = await verificationMail(email);
  await page.getByLabel("6-digit verification code").fill(code);
  await page.getByLabel("Full name").fill("Test buyer");
  await page.locator("#password").fill(randomUUID());
  await page.getByText("Verify and create account").click();
  await expect(page.getByText(/Email verified/)).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue(email);
  const profile = { name: "Test buyer", password: randomUUID(), role: "buyer" };
  const token = new URLSearchParams(new URL(link).hash.slice(1)).get("token");
  for (const [route, data] of [["verify-code", { email, code }], ["verify-email", { token }]]) {
    const result = await page.request.post("/api/v1/auth/" + route, { data: { ...profile, ...data } });
    expect(result.status()).toBe(400);
  }
});

test("temporary session refresh failure retains guest login input", async ({ page }) => {
  await page.route("**/auth/me", route => route.fulfill({ status: 401, json: { message: "Please log in." } }));
  await page.goto("/login");
  const email = page.getByLabel("Email address");
  await email.fill("guest@example.org");
  await page.route("**/auth/me", route => route.fulfill({ status: 503, json: { message: "Session unavailable" } }));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByRole("alert")).toContainText("Session unavailable");
  await expect(email).toHaveValue("guest@example.org");
});

test("Sign up and Log in are labeled first-row actions on phones, tablets and desktops", async ({ page }) => {
  const signup = page.locator("header").getByRole("link", { name: "Sign up", exact: true });
  const login = page.locator("header").getByRole("link", { name: "Log in", exact: true });
  for (const width of [320, 350, 351, 360, 390, 540, 541, 600, 601, 768, 981, 1100, 1440]) {
    await page.setViewportSize({ width, height: 760 });
    await page.goto("/");
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(login).toBeInViewport({ ratio: 1 });
    expect(await login.innerText()).toBe("Log in");
    await expect(signup).toBeInViewport({ ratio: 1 });
    expect(await signup.innerText()).toBe("Sign up");
    const signupBox = await signup.boundingBox();
    const box = await login.boundingBox();
    expect(signupBox.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(signupBox.y - box.y)).toBeLessThan(2);
    expect(signupBox.x + signupBox.width).toBeLessThan(box.x);
    expect(box.y, String(width)).toBeLessThan(40);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width).toBeGreaterThan(width * 0.85);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.setViewportSize({ width: 360, height: 740 });
  await signup.focus();
  await page.keyboard.press("Tab");
  await expect(login).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email address")).toBeInViewport();
  await expect(page.getByRole("button", { name: "Log in", exact: true })).toBeInViewport();
  await signup.click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByLabel("Email address")).toBeInViewport();
  await expect(page.getByRole("button", { name: "Send verification link" })).toBeInViewport();
  await expect(signup).toHaveAttribute("aria-current", "page");
  await page.locator("main").getByRole("link", { name: "Log in" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
});

test("mobile preview explains login and blocks guest access", async ({ page }) => {
  await page.route("**/auth/me", route => route.fulfill({ json: { user: null, demo: true } }));
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
  const login = page.locator("header").getByRole("link", { name: "Log in", exact: true });
  await expect(login).toBeInViewport({ ratio: 1 });
  expect(await login.innerText()).toBe("Log in");
  await login.click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
  await expect(page.locator("form")).toHaveCount(0);
  await page.locator("header").getByRole("link", { name: "Sign up" }).click();
  await expect(page.getByRole("heading", { name: "Sign up" })).toBeVisible();
  await expect(page.locator("input")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Continue as guest" })).toHaveCount(0);
  await expect(page.locator("article")).toHaveCount(0);
});

test("signed-out deep links never request marketplace data", async ({ page }) => {
  const requests = [];
  page.on("request", req => { if (req.url().includes("/api/v1/listings")) requests.push(req.url()); });
  for (const path of ["/", "/breeds", "/help", "/?saved=1#explore"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect(page.locator("article, nav")).toHaveCount(0);
  }
  expect(requests).toEqual([]);
});

test("login distinguishes startup errors and retries without showing private pages", async ({ page }) => {
  let code;
  await page.route("**/auth/me", route => route.fulfill(code
    ? { status: 503, json: { code } } : { status: 401, json: { code: "SESSION_REQUIRED" } }));
  for (const [failure, message] of [["DB_NETWORK", "database is unavailable"],
    ["CONFIG_SMTP", "setup is incomplete"], ["AUTH_UNAVAILABLE", "account service is unavailable"]]) {
    code = failure;
    await page.goto("/login");
    await expect(page.getByRole("alert")).toContainText(message);
    await expect(page.locator("form, article")).toHaveCount(0);
  }
  code = null;
  await page.getByRole("button", { name: "Reload page" }).click();
  await expect(page.getByLabel("Email address")).toBeVisible();
});
