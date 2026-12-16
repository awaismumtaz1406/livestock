import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readdir, readFile, unlink } from "node:fs/promises";
import path from "node:path";

async function verificationLink(email) {
  const dir = path.resolve("../backend/.mail");
  for (const file of await readdir(dir)) {
    const message = await readFile(path.join(dir, file), "utf8").catch(() => "");
    if (!message.startsWith("To: " + email + "\n")) continue;
    await unlink(path.join(dir, file));
    return message.match(/http:\/\/127\.0\.0\.1:4173\/verify-email#token=[a-f0-9]+/)[0];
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
  await page.goto("/");
  await page.getByRole("button", { name: "Sign up to see details" }).first().click();
  await expect(page).toHaveURL(/\/signup$/);
  await page.goto("/login");
  await page.getByRole("link", { name: "Sign up" }).click();
  await page.getByLabel("Email address").fill(email);
  await layout();
  await button("Send verification link").click();
  await expect(heading("Check your email")).toBeVisible();
  await expect(button("Resend verification link")).toBeDisabled();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.goto(await verificationLink(email));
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
