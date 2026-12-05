import { chromium } from "playwright-core";
import fs from "fs";
import path from "path";

const OUT = path.resolve("C:/Users/User/Financial_analysis_fyp/e2e-proof/shots");
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const bad = [];
function note(msg) {
  console.log(msg);
  lines.push(msg);
}

const browser = await chromium.launch({ channel: "chrome", headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("response", (res) => {
  const url = res.url();
  if (url.includes("127.0.0.1:8000") && res.status() >= 400) {
    bad.push(`${res.status()} ${url}`);
  }
});
page.on("pageerror", (err) => bad.push(`PAGE ${err.message}`));

async function shot(name) {
  await page.screenshot({ path: path.join(OUT, name), fullPage: true });
  note(`SHOT ${name}`);
}

async function goto(url, text) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  if (text) await page.getByText(text, { exact: false }).first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(700);
}

async function step(name, fn) {
  try {
    await fn();
    note(`OK ${name}`);
  } catch (err) {
    note(`FAIL ${name}: ${err instanceof Error ? err.message : String(err)}`);
    try {
      await shot(`fail-${name.replace(/\s+/g, "-")}.png`);
    } catch {
      /* ignore */
    }
  }
}

try {
  await step("home", async () => {
    await goto("http://127.0.0.1:3000/", "Decision Desk");
    await shot("01-home.png");
  });

  await step("stocks", async () => {
    await goto("http://127.0.0.1:3000/tickers", "Run board on");
    await shot("02-stocks.png");
  });

  await step("favourite", async () => {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByRole("button", { name: "Saved", exact: true }).waitFor({ timeout: 15000 });
    await shot("03-stocks-favourite.png");
  });

  await step("sector-mode", async () => {
    await page.getByRole("button", { name: "Sector", exact: true }).click();
    await page.getByText("Run sector synthesis", { exact: false }).first().waitFor({ timeout: 15000 });
    await shot("04-stocks-sector.png");
    await page.getByRole("button", { name: "Ticker", exact: true }).click();
  });

  await step("supply-chain", async () => {
    await goto("http://127.0.0.1:3000/supply-chain", "Market structure, not just tickers");
    await page.getByText("Companies", { exact: true }).first().waitFor({ timeout: 20000 });
    await shot("05-supply-chain.png");
    const tsm = page.getByRole("button", { name: /TSM/ }).first();
    await tsm.click();
    await page.waitForTimeout(600);
    await shot("06-supply-chain-tsm.png");
    const select = page.locator("select").first();
    const labels = await select.locator("option").allTextContents();
    note(`supply sectors: ${labels.join(" | ")}`);
    if (labels.length > 1) {
      await select.selectOption({ index: 1 });
      await page.waitForTimeout(1200);
      await shot("07-supply-chain-second-sector.png");
    }
  });

  await step("analysts", async () => {
    await goto("http://127.0.0.1:3000/agents", "Agents");
    await shot("08-analysts.png");
  });

  await step("track-record", async () => {
    await goto("http://127.0.0.1:3000/accuracy", "Trust Ledger");
    await shot("09-track-record.png");
  });

  await step("reports", async () => {
    await goto("http://127.0.0.1:3000/reports", "Recent Reports");
    await shot("10-reports.png");
  });

  await step("signals", async () => {
    await goto("http://127.0.0.1:3000/signals", "Signal Evidence Library");
    await shot("11-signals.png");
  });

  await step("sectors", async () => {
    await goto("http://127.0.0.1:3000/sectors", "Sectors");
    await page.waitForTimeout(1500);
    await shot("12-sectors.png");
  });

  await step("settings", async () => {
    await goto("http://127.0.0.1:3000/settings", "Your API Keys");
    await shot("13-settings.png");
  });

  await step("profile", async () => {
    await goto("http://127.0.0.1:3000/profile", "Display name");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByPlaceholder("Enter display name").fill("Charlie");
    await page.getByRole("button", { name: "Save" }).click();
    await page.getByText("Charlie", { exact: true }).waitFor({ timeout: 15000 });
    await shot("14-profile.png");
  });

  await step("admin", async () => {
    await goto("http://127.0.0.1:3000/admin", "Operator console");
    await shot("15-admin.png");
  });

  await step("admin-system", async () => {
    await goto("http://127.0.0.1:3000/admin/system", "System Health");
    await page.waitForTimeout(1000);
    await shot("16-admin-system.png");
  });

  await step("admin-pipeline", async () => {
    await goto("http://127.0.0.1:3000/admin/pipeline", "Analysis Pipeline");
    await page.getByPlaceholder("NVDA").waitFor({ timeout: 15000 });
    await shot("17-admin-pipeline.png");
  });

  await step("admin-access", async () => {
    await goto("http://127.0.0.1:3000/admin/access", "Access management");
    await page.getByPlaceholder("name@example.com").fill("e2e-check@example.com");
    await page.getByRole("button", { name: "Invite" }).click();
    await page.getByText("e2e-check@example.com").waitFor({ timeout: 15000 });
    await shot("18-admin-invite.png");
    await page.getByRole("button", { name: "Remove" }).click();
    await page.getByText("No invited emails yet").waitFor({ timeout: 15000 });
    await shot("19-admin-invite-removed.png");
  });

  await step("login", async () => {
    await goto("http://127.0.0.1:3000/login", "Sign in to MarketPulse");
    await shot("20-login.png");
  });

  await step("signup", async () => {
    await goto("http://127.0.0.1:3000/signup", "Sign");
    await shot("21-signup.png");
  });

  await step("run-board", async () => {
    await goto("http://127.0.0.1:3000/tickers", "Run board on NVDA");
    for (const name of ["Value Analyst", "Momentum Analyst", "Risk Analyst"]) {
      await page.getByRole("switch", { name: `Disable ${name} for the next board run` }).click();
    }
    await shot("22-one-analyst-enabled.png");
    await page.getByRole("button", { name: /Run board on NVDA/ }).click();
    await page.waitForTimeout(2000);
    await shot("23-run-launched.png");

    const deadline = Date.now() + 12 * 60 * 1000;
    let items = [];
    while (Date.now() < deadline) {
      const res = await fetch("http://127.0.0.1:8000/api/v1/pipeline/runs?page=1&page_size=20");
      const data = await res.json();
      items = data.items || [];
      const open = items.filter((item) => item.status === "pending" || item.status === "running");
      note(
        `poll n=${items.length} open=${open.length} ` +
          items
            .map((item) => `${item.id}:${item.status}:${item.current_node || ""}${item.error ? ":ERR" : ""}`)
            .join(" | ")
      );
      if (items.length && open.length === 0) break;
      await page.waitForTimeout(8000);
    }
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText("NVDA", { exact: false }).first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    await shot("24-run-result.png");

    const done = items.filter((item) => item.status === "completed");
    const failed = items.filter((item) => item.status === "failed" || item.error);
    note(`run done=${done.length} failed=${failed.length}`);
    if (failed.length) {
      for (const item of failed) note(`error ${item.id}: ${(item.error || "").slice(0, 400)}`);
    }
    if (!done.length) throw new Error("no completed analysis run");
  });

  await step("signals-after", async () => {
    await goto("http://127.0.0.1:3000/signals", "Signal Evidence Library");
    await page.waitForTimeout(1200);
    await shot("25-signals-after.png");
    const link = page.locator('a[href^="/signals/"]').first();
    if (await link.count()) {
      await link.click();
      await page.waitForTimeout(1200);
      await shot("26-signal-detail.png");
    } else {
      note("no signal detail link");
    }
  });

  await step("reports-after", async () => {
    await goto("http://127.0.0.1:3000/reports", "Recent Reports");
    await page.waitForTimeout(1200);
    await shot("27-reports-after.png");
    const link = page.locator('a[href^="/reports/"]').first();
    if (await link.count()) {
      await link.click();
      await page.waitForTimeout(1200);
      await shot("28-report-detail.png");
    } else {
      note("no report detail link");
    }
  });
} finally {
  fs.writeFileSync(path.join(OUT, "log.txt"), `${lines.join("\n")}\n\nHTTP\n${bad.join("\n")}\n`, "utf8");
  await browser.close();
}

if (lines.some((line) => line.startsWith("FAIL "))) process.exitCode = 1;
