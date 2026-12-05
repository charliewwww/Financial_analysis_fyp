import { chromium } from "playwright-core";
import path from "path";

const OUT = path.resolve("C:/Users/User/Financial_analysis_fyp/e2e-proof/shots");
const API = "http://127.0.0.1:8000/api/v1";
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

const launched = [];
await page.route("**/api/v1/pipeline/runs/fanout", async (route) => {
  const request = route.request();
  if (request.method() !== "POST") return route.continue();
  const body = JSON.parse(request.postData() || "{}");
  launched.push(body.ticker);
  await route.continue({ postData: JSON.stringify({ ...body, dry_run: true }) });
});

async function favourites() {
  const res = await fetch(`${API}/watchlist`);
  return (await res.json()).map((item) => item.ticker);
}

await page.goto("http://127.0.0.1:3000/list", { waitUntil: "domcontentloaded" });
await page.getByRole("heading", { name: "Stock list" }).waitFor();
await page.getByRole("button", { name: "US", exact: true }).click();
await page.getByRole("button", { name: "Scan NVDA" }).waitFor({ timeout: 60000 });

const nvdaHeart = page.getByRole("button", { name: /NVDA (from|to) favourites/ });
console.log("NVDA heart pressed", await nvdaHeart.getAttribute("aria-pressed"));

await page.getByRole("button", { name: "Add AAPL to favourites" }).click();
await page.getByRole("button", { name: "Remove AAPL from favourites" }).waitFor();
console.log("after heart AAPL", await favourites());

await page.getByRole("button", { name: "♥ Favourites" }).click();
await page.waitForTimeout(300);
const favRows = await page.locator("ul li").allInnerTexts();
console.log("favourites filter rows", favRows.map((t) => t.split("\n")[0]));
await page.screenshot({ path: path.join(OUT, "43-list-favourites.png"), fullPage: false });

await page.getByRole("button", { name: "Remove AAPL from favourites" }).click();
await page.getByRole("button", { name: "Add AAPL to favourites" }).waitFor().catch(() => {});
await page.waitForTimeout(500);
console.log("after unheart AAPL", await favourites());
await page.getByRole("button", { name: "All", exact: true }).click();

await page.getByLabel("Filter by ticker").fill("AAPL");
await page.getByRole("button", { name: "Scan AAPL" }).click();
await page.getByRole("button", { name: "Scanning AAPL" }).waitFor({ timeout: 10000 });
console.log("single scan started", launched);
await page.screenshot({ path: path.join(OUT, "44-list-scan-one.png"), fullPage: false });
await page.getByRole("button", { name: "Scan AAPL" }).waitFor({ timeout: 90000 });
console.log("single scan finished");

await page.getByLabel("Filter by ticker").fill("MS");
await page.waitForTimeout(300);
const scanAll = page.getByRole("button", { name: /^Scan all/ });
console.log("scan all label", await scanAll.innerText());
await scanAll.click();
await page.getByRole("heading", { name: /^Scan \d+ stocks?\?/ }).waitFor();
console.log("confirm text", (await page.locator("section p").first().innerText()).slice(0, 260));
await page.screenshot({ path: path.join(OUT, "45-list-scan-all-confirm.png"), fullPage: false });
await page.getByRole("button", { name: "Start scan" }).click();
await page.getByRole("button", { name: "Stop scan" }).waitFor();
await page.getByText("Scanning stock list").waitFor();
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, "46-list-scan-all-running.png"), fullPage: false });
await page.getByRole("button", { name: /^Scan all/ }).waitFor({ timeout: 180000 });
console.log("scan all finished, launched", launched);

await page.setViewportSize({ width: 390, height: 844 });
await page.getByLabel("Filter by ticker").fill("");
await page.waitForTimeout(500);
console.log("mobile overflow", await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]));
await page.screenshot({ path: path.join(OUT, "47-list-actions-mobile.png"), fullPage: false });

await browser.close();
