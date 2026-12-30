// The check must catch what it is there for, otherwise a green tick means nothing.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { check, openBrowser } from "../scripts/check.mjs";
import { load } from "../scripts/specimens.mjs";

let browser, dir;
before(async () => {
  browser = await openBrowser();
  dir = await mkdtemp(join(tmpdir(), "zoo-"));
});
after(async () => {
  await browser?.close();
  if (dir) await rm(dir, { recursive: true, force: true });
});

const html = (body, css = "") =>
  `<!doctype html>\n<html lang="en">\n<head>\n<title>Test</title>\n<style>${css}</style>\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
const info = (proof, more = {}) => ({
  title: "T", effect: "blocked", size: [320, 300], try: "T", happens: "T", repair: "T", origin: "T", author: "someone", proof, ...more,
});

let count = 0;
async function problems(broken, fixed, details) {
  const name = `case-${++count}`;
  await mkdir(join(dir, name));
  await writeFile(join(dir, name, "broken.html"), broken);
  await writeFile(join(dir, name, "fixed.html"), fixed);
  await writeFile(join(dir, name, "specimen.json"), typeof details === "string" ? details : JSON.stringify(details));
  return (await check(browser, await load(name, dir))).problems.join("\n");
}

const click = { probe: "receives-click", target: "#b" };
const button = '<button id="b">Go</button>';
const cover = "body::after { content: ''; position: fixed; inset: 0; }";

test("a real pair passes", async () => {
  assert.equal(await problems(html(button, cover), html(button), info(click)), "");
});

test("a broken page that works is refused", async () => {
  assert.match(await problems(html(button + "<p>a</p>"), html(button), info(click)), /broken\.html works/);
});

test("a repair that repairs nothing is refused", async () => {
  assert.match(await problems(html(button, cover), html(button + "<p>a</p>", cover), info(click)), /still broken/);
});

test("removing the element is no repair", async () => {
  assert.match(await problems(html(button, cover), html("<p>Nothing here</p>"), info(click)), /matches 0 elements/);
});

test("hiding what sticks out is no repair", async () => {
  const wide = '<div style="width: 900px">wide</div>';
  const result = await problems(html(wide), html(wide, "body { overflow-x: hidden; }"), info({ probe: "fits-width" }));
  assert.match(result, /still broken/);
});

test("a page that works only sometimes is refused", async () => {
  const script = `<script>if (Math.random() < 0.5) document.head.append(Object.assign(document.createElement("style"), { textContent: "${cover}" }))</script>`;
  // Chance gives the same answer three times in one of four tries, so look more often
  let seen = "";
  for (let i = 0; i < 12 && !/run to run/.test(seen); i++) seen = await problems(html(button + script), html(button), info(click));
  assert.match(seen, /run to run/);
});

test("something that moves right after loading is noticed, however slow the computer is", async () => {
  const late = '<div id="n"></div>' + button + '<script>setTimeout(() => (document.querySelector("#n").style.height = "50px"), 5)</script>';
  assert.equal(await problems(html(late), html(late, "#n { min-height: 50px; }"), info({ probe: "stays-put", target: "#b" })), "");
});

test("a drawing may contain shapes and nothing that runs or loads", async () => {
  const drawn = async (inside) => {
    const name = `case-${++count}`;
    await mkdir(join(dir, name));
    await writeFile(join(dir, name, "broken.html"), html(button, cover));
    await writeFile(join(dir, name, "fixed.html"), html(button));
    await writeFile(join(dir, name, "specimen.json"), JSON.stringify(info(click)));
    await writeFile(join(dir, name, "drawing.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">${inside}</svg>`);
    return (await load(name, dir)).problems.join("\n");
  };
  assert.equal(await drawn('<rect class="page" x="60" y="18" width="120" height="150" rx="4"/>\n<path class="fault-line" d="M76 42h60"/>'), "");
  for (const bad of ["<script>alert(1)</script>", '<path d="M0 0" onclick="alert(1)"/>', '<image href="https://example.com/a.png"/>', "<style>*{}</style>", '<path class="bar" d="M0 0"/>', "text"])
    assert.match(await drawn(bad), /may only contain/, bad);
  assert.match(await drawn('</svg><p>out</p><svg>'), /may only contain/);
});

test("requests to other addresses are refused", async () => {
  for (const extra of [
    '<img src="https://example.com/a.png" alt="">',
    '<script>fetch("https://example.com/").catch(() => {})</script>',
    '<script src="https://example.com/a.js"></script>',
  ])
    assert.match(await problems(html(button + extra, cover), html(button), info(click)), /from outside/);
});

test("script errors are reported", async () => {
  assert.match(await problems(html(button + "<script>nope()</script>", cover), html(button), info(click)), /nope is not defined/);
});

test("a ring drawn with box-shadow counts as visible focus", async () => {
  const broken = html(button, "button:focus { outline: none; }");
  const fixed = html(button, "button:focus { outline: none; box-shadow: 0 0 0 3px red; }");
  assert.equal(await problems(broken, fixed, info({ probe: "focus-visible", target: "#b" })), "");
});

test("file mistakes get a clear sentence", async () => {
  const good = [html(button, cover), html(button)];
  assert.match(await problems(...good, "{ nope"), /not valid JSON/);
  assert.match(await problems(...good, info(click, { effect: "bad" })), /"effect" must be one of/);
  assert.match(await problems(...good, info(click, { colour: "red" })), /unknown entry "colour"/);
  assert.match(await problems(...good, info(click, { author: "@me" })), /GitHub user name/);
  assert.match(await problems(...good, info(click, { title: "TODO" })), /still says TODO/);
  assert.match(await problems(...good, info({ probe: "magic" })), /"proof\.probe" must be one of/);
  assert.match(await problems(...good, info({ probe: "ends-with", target: "#b", state: "gone" })), /"proof\.state" must be/);
  assert.match(await problems(good[0], good[0], info(click)), /are the same/);
  assert.match(await problems(good[0].replace(' lang="en"', ""), good[1], info(click)), /needs a language/);
});
