// Draws site/preview.png, the picture that shows up when somebody shares a link.
//   npm run preview
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { build } from "./build.mjs";
import { openBrowser } from "./check.mjs";
import { ROOT, fontData } from "./specimens.mjs";

await build();
const css = (await readFile(join(ROOT, "site/style.css"), "utf8")).replace("fonts/atkinson.woff2", await fontData());
const browser = await openBrowser();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const drawings = await Promise.all(["cookie-bar-covers-send", "header-hides-heading", "long-address-widens-page"].map((name) => readFile(join(ROOT, "specimens", name, "drawing.svg"), "utf8")));
await page.setContent(`<!doctype html><html lang="en"><title>Preview</title><style>${css}
body { max-width: none; padding: 56px 60px; } h1 { font-size: 62px; margin: 14px 0 44px; } p { font-size: 28px; font-weight: 700; }
div { display: grid; grid-template-columns: repeat(3, 1fr); gap: 28px; } .drawing { padding: 5% 12%; }</style>
<p>UI Bug Zoo</p><h1>Interface bugs you can try, and the lines that fix them</h1><div>${drawings.map((d) => `<span class="drawing">${d}</span>`).join("")}</div>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(ROOT, "site/preview.png") });
await browser.close();
