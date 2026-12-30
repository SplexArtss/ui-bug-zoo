// Proves every specimen: the probe has to fail on broken.html and pass on fixed.html.
//   node scripts/check.mjs [name ...]
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { probe } from "./probes.mjs";
import { enclose, fontData, load, names } from "./specimens.mjs";

const ADDRESS = "http://specimen.test/";
const ROUNDS = 3; // a proof that only works sometimes is no proof

export async function openBrowser() {
  // The version that belongs to playwright-core first, because every computer gets the same one
  for (const options of [{}, { channel: "chrome" }, { channel: "msedge" }]) {
    try {
      return await chromium.launch(options);
    } catch {}
  }
  throw new Error("No browser found. Run: npx playwright-core install chromium");
}

async function look(browser, specimen, file) {
  const { size, proof } = specimen.info;
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] } });
  const outside = [];
  const errors = [];
  try {
    const page = await context.newPage();
    const html = enclose(specimen[file], await fontData());
    await context.route("**/*", (route) => {
      const url = route.request().url();
      if (url === ADDRESS) return route.fulfill({ contentType: "text/html; charset=utf-8", body: html });
      if (!url.endsWith("/favicon.ico")) outside.push(url);
      return route.abort();
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.text().includes("Content Security Policy") && outside.push(message.text()));
    page.setDefaultTimeout(3000);
    if (proof.probe === "stays-put") {
      // The clock of the page stands still until the probe has looked once. Otherwise a slow computer looks too late.
      await page.clock.install({ time: 0 });
      await page.clock.pauseAt(3_600_000); // one hour later, so that it is surely in the future
    }
    await page.goto(ADDRESS);
    await page.evaluate(() => document.fonts.ready);
    if (proof.target) {
      const count = await page.locator(proof.target).count();
      if (count !== 1) return { error: `"${proof.target}" matches ${count} elements, it has to be exactly one.` };
    }
    const result = await probe(page, proof);
    if (outside.length) return { error: `the page wants something from outside: ${outside[0].slice(0, 200)}` };
    if (errors.length) return { error: `the script of the page stops with: ${errors[0]}` };
    return result;
  } catch (error) {
    return { error: error.message.split("\n")[0] };
  } finally {
    await context.close();
  }
}

/** Returns { name, problems, broken, fixed }. No problems means that the proof holds. */
export async function check(browser, specimen) {
  const { name, problems } = specimen;
  if (problems.length) return { name, problems };
  const seen = {};
  const found = [];
  for (const file of ["broken", "fixed"]) {
    const rounds = await Promise.all(Array.from({ length: ROUNDS }, () => look(browser, specimen, file)));
    const error = rounds.find((r) => r.error);
    seen[file] = rounds[0].saw;
    if (error) found.push(`${file}.html: ${error.error}`);
    else if (rounds.some((r) => r.ok !== rounds[0].ok)) found.push(`${file}.html: the result changes from run to run.`);
    else if (file === "broken" && rounds[0].ok) found.push(`broken.html works. ${rounds[0].saw} The bug has to show up here.`);
    else if (file === "fixed" && !rounds[0].ok) found.push(`fixed.html is still broken. ${rounds[0].saw}`);
  }
  return { name, problems: found, ...seen };
}

/** Runs `work` for every item, a few at a time. */
export async function each(items, work, lanes = 4) {
  const results = [];
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await work(items[i]);
    }
  };
  await Promise.all(Array.from({ length: lanes }, lane));
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = await names();
  const wanted = process.argv.slice(2);
  const unknown = wanted.filter((name) => !all.includes(name));
  if (unknown.length) {
    console.error(`There is no specimens/${unknown[0]}.`);
    process.exit(1);
  }
  const specimens = await Promise.all((wanted.length ? wanted : all).map((name) => load(name)));
  const browser = await openBrowser();
  const results = await each(specimens, (specimen) => check(browser, specimen));
  await browser.close();
  for (const r of results) {
    console.log(`${r.problems.length ? "✗" : "✓"} ${r.name}`);
    if (r.problems.length) for (const problem of r.problems) console.log(`    ${problem}`);
    else console.log(`    broken: ${r.broken}\n    fixed:  ${r.fixed}`);
    if (process.env.GITHUB_ACTIONS) for (const problem of r.problems) console.log(`::error file=specimens/${r.name}/specimen.json::${problem.replace(/%/g, "%25").replace(/\n/g, "%0A")}`);
  }
  const bad = results.filter((r) => r.problems.length).length;
  console.log(bad ? `\n${bad} of ${results.length} need work.` : `\nAll ${results.length} hold.`);
  process.exitCode = bad ? 1 : 0;
}
