import { chromium } from "playwright-core";
import path from "path";

const OUT = path.resolve("C:/Users/User/Financial_analysis_fyp/e2e-proof/shots");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

await page.goto("http://127.0.0.1:3000/supply-chain", { waitUntil: "domcontentloaded" });
await page.getByText("Market structure, not just tickers").waitFor({ timeout: 30000 });
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, "32-mobile-supply-closed.png"), fullPage: false });

await page.getByRole("button", { name: "Open navigation menu" }).click();
await page.getByRole("dialog", { name: "Navigation" }).waitFor();
await page.waitForTimeout(300);
const box = await page.locator("#mobile-nav-drawer").boundingBox();
const home = await page.getByRole("link", { name: "Home", exact: true }).boundingBox();
const title = await page.getByRole("heading", { name: "Market structure, not just tickers" }).boundingBox();
console.log("drawer", box);
console.log("home", home);
console.log("title", title);
const overlaps =
  home &&
  title &&
  home.x < title.x + title.width &&
  home.x + home.width > title.x &&
  home.y < title.y + title.height &&
  home.y + home.height > title.y;
console.log("menu overlaps title", overlaps);
await page.screenshot({ path: path.join(OUT, "33-mobile-menu-open.png"), fullPage: false });

await page.goto("http://127.0.0.1:3000/spend", { waitUntil: "domcontentloaded" });
await page.getByRole("heading", { name: "Run spend" }).waitFor({ timeout: 30000 });
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, "34-spend-mobile.png"), fullPage: true });

await page.setViewportSize({ width: 1280, height: 900 });
await page.goto("http://127.0.0.1:3000/spend", { waitUntil: "domcontentloaded" });
await page.getByRole("heading", { name: "Run spend" }).waitFor({ timeout: 30000 });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, "35-spend-desktop.png"), fullPage: true });

await browser.close();
