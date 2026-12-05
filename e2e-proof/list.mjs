import { chromium } from "playwright-core";
import path from "path";

const OUT = path.resolve("C:/Users/User/Financial_analysis_fyp/e2e-proof/shots");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

function overflow() {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
}

await page.goto("http://127.0.0.1:3000/list", { waitUntil: "domcontentloaded" });
await page.getByRole("heading", { name: "Stock list" }).waitFor({ timeout: 30000 });
await page.getByRole("link", { name: /NVDA/ }).first().waitFor({ timeout: 90000 });
const usCount = await page.locator("ul li").count();
console.log("us rows", usCount, await overflow());
await page.screenshot({ path: path.join(OUT, "36-list-desktop.png"), fullPage: false });

await page.getByLabel("Filter by ticker").fill("NVDA");
await page.waitForTimeout(200);
const filtered = await page.locator("ul li").count();
console.log("filtered NVDA rows", filtered);
await page.getByRole("link", { name: /NVDA/ }).first().click();
await page.waitForURL(/\/tickers\?ticker=NVDA/);
await page.getByRole("heading", { name: "Stocks" }).waitFor({ timeout: 30000 });
console.log("opened", page.url());
await page.screenshot({ path: path.join(OUT, "37-list-opened-nvda.png"), fullPage: false });

await page.goto("http://127.0.0.1:3000/list", { waitUntil: "domcontentloaded" });
await page.getByRole("button", { name: "HK" }).click();
await page.getByRole("link", { name: /0700\.HK/ }).first().waitFor({ timeout: 90000 });
const hkCount = await page.locator("ul li").count();
console.log("hk rows", hkCount, await overflow());
await page.screenshot({ path: path.join(OUT, "38-list-hk-desktop.png"), fullPage: false });

await page.setViewportSize({ width: 390, height: 844 });
await page.goto("http://127.0.0.1:3000/list", { waitUntil: "domcontentloaded" });
await page.getByRole("heading", { name: "Stock list" }).waitFor({ timeout: 30000 });
await page.locator("ul li").first().waitFor({ timeout: 90000 });
const mobile = await overflow();
console.log("mobile overflow", mobile);
const row = await page.locator("ul li").first().boundingBox();
console.log("first row", row);
await page.screenshot({ path: path.join(OUT, "39-list-mobile.png"), fullPage: false });

await page.getByRole("button", { name: "Open navigation menu" }).click();
await page.getByRole("link", { name: "List", exact: true }).waitFor();
await page.screenshot({ path: path.join(OUT, "40-list-mobile-menu.png"), fullPage: false });

await browser.close();
