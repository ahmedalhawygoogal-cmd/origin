/**
 * Minimal Browserless check: open one public page in a managed Chrome and
 * print its title. The rest of Origin is unchanged — this is the one remote
 * browser workflow, kept out of the Next.js bundle.
 *
 *   BROWSERLESS_TOKEN=... npm run browserless:example
 *   npm run browserless:example -- https://another.example/page
 */
import { chromium } from "playwright-core";

const token = process.env.BROWSERLESS_TOKEN?.trim();
if (!token) {
  console.error(
    "BROWSERLESS_TOKEN is not set. Get a token at browserless.io/account and put it in .env.local (see .env.example).",
  );
  process.exit(1);
}

// US West by default. BROWSERLESS_HOST moves the session nearer the target.
const host = process.env.BROWSERLESS_HOST?.trim() || "production-sfo.browserless.io";
const target = process.argv[2] ?? "https://example.com/";

async function main() {
  const browser = await chromium.connectOverCDP(
    `wss://${host}?token=${encodeURIComponent(token)}`,
  );
  try {
    // Keep the default context: newContext() drops the session's launch settings.
    const context = browser.contexts()[0] ?? (await browser.newContext());
    const page = await context.newPage();
    const response = await page.goto(target, { waitUntil: "domcontentloaded" });
    console.log(`status: ${response?.status() ?? "no response"}`);
    console.log(`title:  ${await page.title()}`);
    await page.close();
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error("Browserless run failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
