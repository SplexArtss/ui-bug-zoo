// Opens the finished gallery from disk and uses it like a visitor.
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { get } from "node:http";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { pathToFileURL } from "node:url";
import { build, serve } from "../scripts/build.mjs";
import { each, openBrowser } from "../scripts/check.mjs";
import { ROOT, names } from "../scripts/specimens.mjs";

const address = (path) => pathToFileURL(join(ROOT, "dist", path)).href;
let browser, pages;
before(async () => {
  await build();
  pages = ["index.html", ...(await readdir(join(ROOT, "dist/bugs"))).map((file) => `bugs/${file}`)];
  browser = await openBrowser();
});
after(() => browser?.close());

test("every page works on a phone and on a desk, without errors", async () => {
  assert.equal(pages.length, (await names()).length + 1);
  await each(pages.flatMap((path) => [[path, 360], [path, 1280]]), async ([path, width]) => {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    page.setDefaultTimeout(10_000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    await page.goto(address(path));
    if (path === "index.html") {
      assert.equal(await page.locator(".bugs li:not(.invite) a").count(), pages.length - 1);
      assert.equal(await page.locator(".bugs svg").count(), pages.length - 1);
      assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width, `${path} is too wide at ${width}`);
      assert.deepEqual(errors, [], path);
      return page.close();
    }
    const sides = { broken: page.locator('[data-side="broken"] iframe'), fixed: page.locator('[data-side="fixed"] iframe') };
    await sides.broken.contentFrame().locator("body").waitFor();
    await sides.fixed.contentFrame().locator("body").waitFor({ state: "attached" });
    assert.ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= width, `${path} is too wide at ${width}`);
    assert.ok(await sides.broken.isVisible());
    // One page at a time, with a switch
    assert.ok(await sides.fixed.isHidden());
    const button = page.getByRole("button", { name: "Fixed", exact: true });
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.ok(await sides.broken.isHidden());
    assert.ok(await sides.fixed.isVisible());
    assert.deepEqual(errors, [], path);
    await page.close();
  });
});

test("links on the pages lead somewhere", async () => {
  for (const path of pages) {
    const text = await readFile(join(ROOT, "dist", path), "utf8");
    const visible = text.replace(/<script type="application\/json">.*?<\/script>/gs, "");
    for (const [, target] of visible.matchAll(/(?:href|src)="(?!https:)([^"]+)"/g)) {
      const file = new URL(target, address(path));
      await readFile(file.pathname.endsWith("/") ? new URL("index.html", file) : file);
    }
  }
});

test("shared links show a picture", async () => {
  const picture = await readFile(join(ROOT, "dist/preview.png"));
  assert.deepEqual([picture.readUInt32BE(16), picture.readUInt32BE(20)], [1200, 630]);
  for (const path of pages) assert.match(await readFile(join(ROOT, "dist", path), "utf8"), /og:image" content="https:[^"]+\/preview\.png"/);
});

test("the local server hands out the gallery and nothing else", async () => {
  const server = await serve(0);
  const { port } = server.address();
  const status = (path, host = `localhost:${port}`) =>
    new Promise((done, fail) => get({ host: "127.0.0.1", port, path, headers: { host }, agent: false }, (r) => (r.resume(), done(r.statusCode))).on("error", fail));
  try {
    assert.equal(await status("/"), 200);
    assert.equal(await status("/style.css"), 200);
    for (const path of ["/..%2fpackage.json", "/..%5cpackage.json", "/bugs/..%2f..%2fpackage.json", "/%2e%2e%2fpackage.json", "/bugs"]) assert.equal(await status(path), 404, path);
    assert.equal(await status("/%"), 400);
    assert.equal(await status("/", "example.com"), 403);
  } finally {
    server.close();
  }
});

test("a link inside the frame stays inside the frame", async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(address("bugs/header-hides-heading.html"));
  const frame = page.locator('[data-side="fixed"] iframe').contentFrame();
  await page.getByRole("button", { name: "Fixed", exact: true }).click();
  await frame.getByRole("link", { name: "Opening hours" }).click();
  await page.waitForTimeout(300);
  const heading = await frame.locator("#hours").boundingBox();
  assert.ok(heading.y - (await page.locator('[data-side="fixed"] iframe').boundingBox()).y < 90);
  await page.close();
});

test("the frame cannot reach the gallery or the internet", async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  await page.goto(address("bugs/cookie-bar-covers-send.html"));
  const frame = await (await page.locator("iframe").first().elementHandle()).contentFrame();
  await frame.waitForSelector("h1");
  const reach = await frame.evaluate(async () => {
    const attempt = async (action) => {
      try {
        await action();
        return "reached";
      } catch {
        return "refused";
      }
    };
    return [
      await attempt(() => parent.document.title),
      await attempt(() => localStorage.length),
      await attempt(() => fetch("https://example.com/", { mode: "no-cors" })),
    ];
  });
  assert.deepEqual(reach, ["refused", "refused", "refused"]);
  await page.close();
});
