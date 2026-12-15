import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.beforeEach(async ({ page }) => {
  await page.route("http://localhost:3000/api/v1/**", async (route) => {
    const response = await route.fetch({
      url: route.request().url().replace("localhost:3000", "127.0.0.1:31972"),
    });
    await route.fulfill({ response });
  });
  await page.goto("/");
  await expect(page.getByText("Sahiwal Cattle", { exact: true })).toBeVisible();
});
test("filters, saved animals and layout", async ({ page }) => {
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("Maximum PKR price").fill("80000");
  await expect(page.locator("article")).toHaveCount(1);
  await button("Reset").click();
  await expect(page.getByText("Sahiwal Cattle", { exact: true })).toBeVisible();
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
  await page.getByText("Start selling").click();
  const title = "Sample " + info.project.name;
  for (const [name, value] of Object.entries({
    title,
    breed: "Red Sindhi",
    price: "130000",
    ageMonths: "18",
    weightKg: "270",
    farm: "Sample farm",
    photo: "https://example.org/photo.jpg",
  })) {
    await page.locator("input[name=" + name + "]").fill(value);
  }
  await page.getByText("Post listing").click();
  await expect(page.locator("article").filter({hasText:title})).toContainText(title);
  await page.reload();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByRole("searchbox").fill(title);
  await expect(page.locator("article")).toHaveCount(1);
  await button("Details & reservation").click();
  await page.getByLabel("Mobile number").fill("03001234567");
  await button("Submit request").click();
  await expect(page.getByText(/Request recorded/)).toBeVisible();
  await button("Close").click();
  await expect(page.locator("article")).toContainText(["Reserved"]);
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
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Close", { exact: true }).click();
  await nav.getByText("Help").click();
  await checkPage();
  await page.getByLabel("Search questions").fill("zzzzz");
  await page.getByText("Clear search").click();
  await page.getByText("Where are my favorites saved?").click();
  await expect(page.getByText(/Clearing site data/)).toBeVisible();
  await page.locator("footer").getByText("Sheep").click();
  await expect(page.locator("article")).toContainText("Kajli Sheep");
});
