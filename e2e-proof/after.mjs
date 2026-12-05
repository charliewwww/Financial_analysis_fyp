import { chromium } from "playwright-core";
import path from "path";

const OUT = path.resolve("C:/Users/User/Financial_analysis_fyp/e2e-proof/shots");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

async function shot(url, text, name) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.getByText(text, { exact: false }).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, name), fullPage: true });
  console.log("SHOT", name);
}

await shot("http://127.0.0.1:3000/", "Latest signal", "29-home-after.png");
await shot("http://127.0.0.1:3000/tickers", "Supply Chain Analyst", "30-stocks-after.png");
await shot("http://127.0.0.1:3000/accuracy", "Trust Ledger", "31-track-record-after.png");
await browser.close();
