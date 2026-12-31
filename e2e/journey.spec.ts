import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";

/** Each person gets a separate browser context, like a separate phone. */
async function phone(browser: Browser, number: string, pin = "1234"): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  page.on("pageerror", (err) => { throw err; });
  await page.addInitScript(() => localStorage.getItem("hazri.lang") ?? localStorage.setItem("hazri.lang", "en"));
  await page.goto("/");
  await page.getByLabel("Mobile number").fill(number);
  await page.getByLabel("4 digit PIN").fill(pin);
  await page.getByRole("button", { name: "Log in" }).click();
  return page;
}

test("contractor signs, worker confirms, certificate holds until an insider forges history", async ({ browser }) => {
  const contractor = await phone(browser, "9000000003");
  await contractor.getByLabel("Wage for a full day").fill("700");
  await contractor.getByLabel("Sunita Devi").check();
  // No signal at the site: the entry is signed now and sent later.
  await contractor.context().setOffline(true);
  await contractor.getByRole("button", { name: "Mark hazri" }).click();
  await expect(contractor.getByRole("status")).toContainText("saved on phone");
  await contractor.context().setOffline(false);
  await expect.poll(() => contractor.evaluate(() => localStorage.getItem("hazri.outbox")), { timeout: 15_000 }).toBe("[]");

  const sunita = await phone(browser, "9000000002");
  await expect(sunita.locator(".meter")).toContainText("12");
  await sunita.getByRole("button", { name: "Correct" }).click({ timeout: 15_000 });
  await expect(sunita.locator(".meter")).toContainText("13");

  const ramesh = await phone(browser, "9000000001");
  await ramesh.getByRole("button", { name: "Correct" }).click();
  await expect(ramesh.getByText("You have crossed 90 days")).toBeVisible();

  const saved = ramesh.waitForEvent("download");
  await ramesh.getByRole("button", { name: "Download my signed records" }).click();
  const ledger = JSON.parse(readFileSync(await (await saved).path(), "utf8"));
  expect(ledger.rows.length).toBeGreaterThan(180);

  await ramesh.getByRole("button", { name: "Make my certificate" }).click();
  const link = (await ramesh.locator(".center a").getAttribute("href"))!;
  const official = await (await browser.newContext()).newPage();
  await official.goto(link);
  await expect(official.getByText("RECORDS UNCHANGED")).toBeVisible();
  await expect(official.getByText("90 days", { exact: true })).toBeVisible();

  execFileSync("npx", ["tsx", "server/forge.ts"]);
  await official.reload();
  await expect(official.getByText("NOT VALID")).toBeVisible();
  await expect(official.getByText("does not match what was signed on the phone")).toBeVisible();
});

test("changing the PIN after losing a phone logs the lost phone out", async ({ browser }) => {
  const lost = await phone(browser, "9000000002");
  await expect(lost.locator(".meter")).toBeVisible();
  const mine = await phone(browser, "9000000002");
  await mine.getByText("Lost a phone? Change PIN").click();
  await mine.getByLabel("Current PIN").fill("1234");
  await mine.getByLabel("New PIN").fill("5678");
  await mine.getByRole("button", { name: "Change PIN and block other phones" }).click();
  await expect(mine.getByRole("status")).toContainText("Only this phone can sign now");
  await expect(lost.getByRole("button", { name: "Log in" })).toBeVisible({ timeout: 15_000 });
});

test("real life: answering offline, a night passing, an advance, and Hindi", async ({ browser }) => {
  const worker = await phone(browser, "9000000002", "5678"); // PIN changed by the previous test
  const contractor = await phone(browser, "9000000003");
  const row = contractor.locator("details.item", { hasText: "Sunita Devi" });
  await row.locator("summary").click();
  await row.locator("[name=amount]").fill("20000");
  await row.getByRole("button", { name: "Record payment" }).click();

  const yes = worker.getByRole("button", { name: "Correct" });
  await expect(yes).toBeVisible({ timeout: 15_000 });
  await worker.context().setOffline(true);
  await yes.click();
  await expect(yes).toHaveCount(0); // not asked twice while waiting for signal
  await worker.context().setOffline(false);
  await expect(worker.getByText("Advance taken")).toBeVisible({ timeout: 15_000 });
  await expect(worker.locator(".alert")).toHaveCount(0);

  await worker.getByRole("button", { name: "हिन्दी" }).click();
  await worker.getByRole("link", { name: "मज़दूरी विवरण" }).click();
  await expect(worker.getByRole("heading")).toContainText("मज़दूरी विवरण");
  await worker.route("**/api/**", (r) => r.abort());
  await worker.reload();
  await expect(worker.locator("table")).toBeVisible(); // still readable without signal

  await contractor.clock.install();
  await contractor.reload();
  const date = contractor.locator("[name=date]");
  const before = await date.inputValue();
  await contractor.clock.fastForward("24:00:00");
  await contractor.clock.runFor(6000);
  await expect(date).not.toHaveValue(before);
});
