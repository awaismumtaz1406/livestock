import { test, expect } from "@playwright/test";
import { randomBytes, createHash } from "node:crypto";
import { hashPassword } from "../../backend/src/services/passwords.js";
import { testCode } from "../../backend/test-support/otp.js";
import User from "../../backend/src/models/User.js";
import AxeBuilder from "@axe-core/playwright";
test.beforeEach(async ({ page }) => {
  const database = process.env.E2E_DATABASE;
  if (!/^e2e_[a-f0-9-]{36}$/.test(database)) throw new Error("Test database required");
  const value = randomBytes(32).toString("hex");
  await User.db.openUri("mongodb://127.0.0.1:27017/" + database);
  try {
    await User.create({
      email: value.slice(0, 20) + "@example.org", role: "buyer", name: "Test buyer",
      emailVerifiedAt: new Date(), sessionHash: createHash("sha256").update(value).digest("hex"),
      sessionExpires: new Date(Date.now() + 600000),
    });
  } finally {
    await User.db.close();
  }
  await page.context().addCookies([{ name: "airtel_session", value, url: "http://127.0.0.1:4173", httpOnly: true }]);
  await page.goto("/");
  await expect(page.locator("article")).toHaveCount(6);
});
test("filters, saved animals and layout", async ({ page }) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Maximum PKR price").fill("80000");
  await expect(page.locator("article")).toHaveCount(1);
  await button("Reset").click();
  await expect(page.locator("article")).toHaveCount(6);
  await button("Goat").click();
  await expect(page.locator("article")).toHaveCount(2);
  await button("Favorite Beetal Goat").click();
  await page.reload();
  await expect(button("Favorite Beetal Goat")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button("Goat").click();
  await page.getByLabel("City", { exact: true }).selectOption("Karachi");
  await expect(
    page.getByText("No matching animals.", { exact: false }),
  ).toBeVisible();
  await button("Reset").click();
  await page.getByRole("searchbox").fill("Beetal");
  await expect(page.locator("article")).toHaveCount(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("accessibility and navigation", async ({ page }) => {
  const explore = page.getByRole("link", { name: "Explore" });
  if (await explore.isVisible()) {
    await explore.click();
    await expect(page).toHaveURL(/#explore$/);
  }
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual(
    [],
  );
});
test("post and reserve a listing", async ({ page }, info) => {
  const name = info.project.name;
  const database = process.env.E2E_DATABASE;
  if (!/^e2e_[a-f0-9-]{36}$/.test(database)) throw new Error("Test database required");
  const db = User.db;
  await db.openUri("mongodb://127.0.0.1:27017/" + database);
  const roles = {};
  const temporary = randomBytes(16).toString("hex");
  try {
    for (const role of ["seller", "admin", "buyer"]) {
      const value = randomBytes(32).toString("hex");
      await User.create({
        email: name + role + "@example.org", role, name: name + role, emailVerifiedAt: new Date(),
        ...(role === "admin" ? {
          passwordHash: await hashPassword(temporary),
          temporaryPasswordExpires: new Date(Date.now() + 600000),
        } : {
          sessionHash: createHash("sha256").update(value).digest("hex"),
          sessionExpires: new Date(Date.now() + 600000),
        }),
      });
      roles[role] = { name: "airtel_session", value, url: "http://127.0.0.1:4173", httpOnly: true };
    }
  } finally {
    await db.close();
  }
  await page.context().addCookies([roles.seller]);
  await page.goto("/seller");
  await expect(page.getByRole("heading", { name: "Seller center" })).toBeVisible();
  await page.getByLabel("Farm name").fill("Sample farm " + name);
  await page.getByLabel("City", { exact: true }).fill("Lahore");
  await page.getByText("Submit for review").click();
  await expect(page.locator(".state")).toHaveText("pending");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admin login" })).toBeVisible();
  await page.getByLabel("Email address").fill(name + "admin@example.org");
  await page.locator("#password").fill(temporary);
  await page.getByLabel("Authenticator code").fill(testCode(name + "admin@example.org"));
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.getByLabel("New password", { exact: true }).fill(randomBytes(24).toString("hex"));
  await page.getByText("Set password and log in").click();
  const farm = page.locator(".panel").filter({ hasText: "Sample farm " + name });
  await expect(farm).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await farm.getByLabel("Decision").selectOption("verified");
  await farm.getByText("Save decision").click();
  await expect(farm).toHaveCount(0);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.getByRole("heading", { name: "Admin login" })).toBeVisible();
  await page.goto("/seller");
  await page.getByText("New listing").click();
  const title = "Sample " + info.project.name;
  for (const [name, value] of Object.entries({
    title,
    breed: "Red Sindhi",
    price: "130000",
    ageMonths: "18",
    weightKg: "270",
    photo: "https://res.cloudinary.com/demo/image/upload/sample.jpg",
  })) {
    await page.locator("input[name=" + name + "]").fill(value);
  }
  const retries = [];
  await page.route("**/api/v1/listings", async route => {
    if (route.request().method() !== "POST") return route.continue();
    retries.push(route.request().headers()["idempotency-key"]);
    if (retries.length === 1) {
      await route.fetch();
      return route.abort("failed");
    }
    return route.continue();
  });
  await page.getByText("Post listing").click();
  await expect(page.getByRole("alert")).toContainText("confirm");
  await page.getByText("Post listing").click();
  await expect(page.locator(".record").filter({ hasText: title })).toBeVisible();
  expect(retries[0]).toBeTruthy();
  expect(retries).toEqual([retries[0], retries[0]]);
  await expect(page.locator(".record").filter({ hasText: title })).toHaveCount(1);
  await page.context().addCookies([roles.buyer]);
  await page.goto("/");
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByRole("searchbox").fill(title);
  await expect(page.locator("article")).toHaveCount(1);
  await button("Details & reservation").click();
  await expect(page).toHaveURL(/listing=[a-f0-9]{24}/);
  await page.reload();
  await page.getByLabel("Mobile number").fill("03001234567");
  await button("Submit request").click();
  await expect(page.getByText(/Request recorded/)).toBeVisible();
  await button("Close").click();
  await expect(page.locator("article")).toContainText(["Reserved"]);
  await button("View details").click();
  await page.getByLabel("Mobile number").fill("03007654321");
  await button("Submit request").click();
  await expect(page.getByText(/Request recorded/)).toBeVisible();
  await page.goto("/account");
  await expect(page.locator(".record")).toContainText(title);
  await page.context().addCookies([roles.seller]);
  await page.goto("/seller");
  await expect(page.getByText(/03001234567/)).toBeVisible();
  await expect(page.locator(".record").filter({ hasText: "03007654321" })).toContainText(title);
});

test("directory, guides, help and footer navigation", async ({ page }) => {
  const nav = page.getByRole("navigation", { name: "Main" });
  async function checkPage() {
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map(v => [v.id, v.nodes.map(n => n.target)])).toEqual([]);
  }
  await nav.getByText("Browse breeds").click();
  await checkPage();
  await page.getByRole("button", { name: "Goat", exact: true }).click();
  await expect(page.locator(".breed")).toHaveCount(2);
  await page.locator(".breed").filter({ hasText: "Beetal" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Beetal Goat");
  await nav.getByText("How it works").click();
  await checkPage();
  await page.getByText("For sellers").click();
  await page.getByRole("main").getByText("List an animal").click();
  await expect(page).toHaveURL(/\/seller$/);
  await expect(page.getByRole("heading", { name: "Seller center" })).toBeVisible();
  await nav.getByText("Help").click();
  await checkPage();
  await page.getByLabel("Search questions").fill("zzzzz");
  await page.getByText("Clear search").click();
  await page.getByText("Where are my favorites saved?").click();
  await expect(page.getByText(/Clearing site data/)).toBeVisible();
  await page.locator("footer").getByText("Sheep").click();
  await expect(page.locator("article")).toContainText("Kajli Sheep");
});


test("pagination, URL history and invalid pages", async ({ page }) => {
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.getByRole("button", { name: "Goat", exact: true }).click();
  await expect(page).toHaveURL(/category=Goat/);
  await expect(page.locator("article")).toHaveCount(2);
  await page.goBack();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await page.goto("/?page=999&category=Goat&sort=desc&maxPrice=80000");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page).not.toHaveURL(/page=/);
  await expect(page.getByLabel("Sort listings")).toHaveValue("desc");
  await expect(page.getByLabel("Maximum PKR price")).toHaveValue("80000");
});

test("network errors retain filters on retry", async ({ page }) => {
  await page.route("**/api/v1/listings?*", route => route.abort("failed"));
  await page.getByRole("searchbox").fill("Sahiwal");
  await expect(page.getByText(/Could not reach the server/)).toBeVisible();
  await page.unroute("**/api/v1/listings?*");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.getByRole("searchbox")).toHaveValue("Sahiwal");
});

test("favorite from page two, empty list and direct directory pages", async ({ page }) => {
  await page.getByRole("link", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  const title = await page.locator("article h3").first().innerText();
  await page.locator("article .heart").first().click();
  await page.getByRole("button", { name: "Favorites 1" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText(title);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(1);
  await page.locator("article .heart").click();
  await expect(page.getByText(/No matching animals/)).toBeVisible();
  await page.goto("/breeds?page=2");
  await expect(page.getByText("Kamori")).toBeVisible();
  await page.goto("/help?page=9999");
  await expect(page.getByText("Page 2 of 2")).toBeVisible();
  await expect(page).toHaveURL(/page=2$/);
  await page.goto("/unrecognized");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

test("session outage offers recovery without claiming invalid credentials", async ({ page }) => {
  await page.route("**/auth/me", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await page.context().clearCookies();
  await page.goto("/account");
  await expect(page.getByRole("alert")).toContainText("Service unavailable");
  await page.unroute("**/auth/me");
  await page.getByText("Reload page").click();
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
});

test("public navigation, private indexing and narrow screen layout", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ["/", "/breeds", "/help", "/how-it-works", "/login", "/signup", "/verify-email", "/account", "/seller", "/admin", "/missing"]) {
    const response = await page.goto(path);
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
    await expect(page.locator("main h1")).toBeVisible();
    const indexable = ["/", "/breeds", "/help", "/how-it-works"].includes(path);
    if (indexable) await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", page.url());
    else await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320);
  }
  expect(errors).toEqual([]);
});

test("marketplace waits for recovery from a session outage and invalid prices", async ({ page }) => {
  await page.route("**/auth/me", route => route.fulfill({ status: 503, body: "Unavailable" }));
  await page.goto("/?minPrice=90000&maxPrice=80000");
  await expect(page.getByRole("alert")).toContainText("Service unavailable");
  await expect(page.locator("article")).toHaveCount(0);
  await page.unroute("**/auth/me");
  await page.reload();
  await page.getByRole("button", { name: "Clear prices" }).click();
  await expect(page.locator("article")).toHaveCount(6);
  await page.getByLabel("Minimum PKR price").fill("0.5");
  await expect(page.getByText(/Use whole PKR/)).toBeVisible();
  await page.goto("/help");
  await expect(page.locator("main h1")).toBeVisible();
});

test("empty staging marketplace links to farm registration", async ({ page }) => {
  await page.route("**/api/v1/listings?*", route => route.fulfill({ json: {
    items: [], categories: ["Goat"], cities: ["Lahore"],
    pagination: { page: 1, pages: 0, total: 0, limit: 6 },
  } }));
  await page.reload();
  await expect(page.getByText("No livestock listed yet")).toBeVisible();
  await page.getByRole("link", { name: "Register your farm", exact: true }).click();
  await expect(page).toHaveURL(/\/seller$/);
  await expect(page.getByRole("heading", { name: "Seller center" })).toBeVisible();
});

test("read-only preview keeps account forms and reservation actions unavailable", async ({ page }) => {
  await page.route("**/auth/**/me", route => route.fulfill({ json: { user: null, demo: true } }));
  await page.route("**/auth/me", route => route.fulfill({ json: { user: null, demo: true } }));
  await page.goto("/");
  for (const path of ["/", "/signup", "/login", "/admin", "/seller"]) {
    await page.goto(path);
    await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
    await expect(page.locator("form, article")).toHaveCount(0);
  }
});
