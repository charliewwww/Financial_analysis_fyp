import { chromium } from "playwright-core";
import path from "path";

const OUT = path.resolve("C:/Users/User/Financial_analysis_fyp/e2e-proof/shots");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

async function logoReport() {
  return page.evaluate(() => {
    const imgs = [...document.querySelectorAll("ul img")].filter((img) => img.offsetParent !== null);
    const loaded = imgs.filter((img) => img.complete && img.naturalWidth > 0);
    const first = imgs[0];
    const ticker = first?.closest("a")?.innerText?.split("\n")[0] ?? "";
    const box = first?.getBoundingClientRect();
    const name = first?.parentElement?.querySelector("span")?.getBoundingClientRect();
    return {
      count: imgs.length,
      loaded: loaded.length,
      broken: imgs.length - loaded.length,
      ticker,
      logoLeft: box ? Math.round(box.x) : null,
      nameLeft: name ? Math.round(name.x) : null,
    };
  });
}

await page.goto("http://127.0.0.1:3000/list", { waitUntil: "domcontentloaded" });
await page.getByRole("heading", { name: "Stock list" }).waitFor();
await page.locator("ul img:visible").first().waitFor({ timeout: 30000 });
await page.waitForTimeout(1500);
console.log("us", await logoReport());
await page.screenshot({ path: path.join(OUT, "41-list-logos-desktop.png"), fullPage: false });

await page.getByRole("button", { name: "HK" }).click();
await page.locator("ul img:visible").first().waitFor({ timeout: 30000 });
await page.waitForTimeout(1500);
console.log("hk", await logoReport());

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
console.log("mobile", await logoReport(), await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
})));
await page.screenshot({ path: path.join(OUT, "42-list-logos-mobile.png"), fullPage: false });

await browser.close();
