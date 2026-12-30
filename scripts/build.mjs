// Turns the specimens into the gallery in dist/.
//   node scripts/build.mjs            builds once
//   node scripts/build.mjs --serve    builds again whenever you load a page
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { EFFECTS, ROOT, diff, enclose, fontData, load, names } from "./specimens.mjs";

const REPO = "https://github.com/SplexArtss/ui-bug-zoo";
const SITE = "https://splexartss.github.io/ui-bug-zoo/"; // link previews need full addresses
const DIST = join(ROOT, "dist");
// The front page begins with bugs that a drawing explains at once
const FIRST = ["cookie-bar-covers-send", "translation-cut-off", "header-hides-heading", "dialog-leaves-focus-behind", "focus-ring-removed", "card-swallows-last-line"];
const BLANK = '<svg viewBox="0 0 240 180"><rect class="page" x="60" y="18" width="120" height="150" rx="4"/><path class="title" d="M76 42h60"/><path class="line" d="M76 66h88"/><path class="line" d="M76 84h88"/><path class="line" d="M76 102h56"/></svg>';

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function layout({ title, about, up = "", body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:image" content="${SITE}preview.png">
<meta property="og:image:alt" content="Drawings of three interface bugs, with the fault in red">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${up}icon.svg">
<link rel="stylesheet" href="${up}style.css">
<script src="${up}compare.js" defer></script>
</head>
<body>
<header class="bar">
  <a class="home" href="${up || "./"}">UI Bug Zoo</a>
  <nav aria-label="Main"><a href="${REPO}/blob/main/CONTRIBUTING.md">Contribute</a> <a href="${REPO}">GitHub</a></nav>
</header>
${body}
<footer>
  <p>Open source under the MIT license. This site sets no cookies and loads nothing from other servers.</p>
</footer>
</body>
</html>
`;
}

async function compare({ name, info, broken, fixed }) {
  // The base address keeps links like #hours inside the frame
  const inside = (html) => enclose(html, "@@FONT@@", '<base href="about:srcdoc">');
  const data = { font: await fontData(), broken: inside(broken), fixed: inside(fixed) };
  const [width, height] = info.size;
  const side = (which, label) =>
    `<div class="pane" data-side="${which}"><iframe title="${label}: ${esc(info.title)}" sandbox="allow-scripts" width="${width}" height="${height}"></iframe></div>`;
  return `<div class="compare" data-shown="broken" style="--w:${width};--h:${height}">
  <div class="tools">
    <div class="switch" role="group" aria-label="Version">
      <button type="button" data-show="broken" aria-pressed="true">Broken</button>
      <button type="button" data-show="fixed" aria-pressed="false">Fixed</button>
    </div>
    <button type="button" class="reset">Reset</button>
  </div>
  ${side("broken", "Broken")}
  ${side("fixed", "Fixed")}
  <noscript><p>The live pages need JavaScript. Their code is in specimens/${name}.</p></noscript>
  <script type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
</div>`;
}

function repair(broken, fixed) {
  const lines = diff(broken, fixed);
  const near = (i) => lines.slice(Math.max(0, i - 3), i + 4).some((l) => l.sign !== " ");
  const spoken = { "-": '<span class="spoken">Removed: </span>', "+": '<span class="spoken">Added: </span>', " ": "" };
  const kind = { "-": "del", "+": "ins", " ": "span" };
  let gap = false;
  const out = [];
  lines.forEach((line, i) => {
    if (near(i)) {
      if (gap && out.length) out.push('<span class="gap">…</span>');
      gap = false;
      out.push(`<${kind[line.sign]}>${spoken[line.sign]}${esc(line.text) || " "}</${kind[line.sign]}>`);
    } else gap = true;
  });
  return `<pre tabindex="0" aria-label="Changed lines"><code>${out.join("")}</code></pre>`;
}

async function specimenPage(specimen, before, after) {
  const { name, info, broken, fixed } = specimen;
  return layout({
    title: `${info.title} · UI Bug Zoo`,
    about: info.happens,
    up: "../",
    body: `<main>
<p class="path"><a href="../">All bugs</a></p>
<h1>${esc(info.title)}</h1>
<p class="try">${esc(info.try)}</p>
<div class="stage">
${await compare(specimen)}
<div class="explain">
  <h2>What goes wrong</h2>
  <p>${esc(info.happens)}</p>
  <h2>The fix</h2>
  <p>${esc(info.repair)}</p>
  ${repair(broken, fixed)}
  <details>
    <summary>Test and origin</summary>
    <dl>
      <dt>Test</dt><dd><code>${info.proof.probe}</code>${info.proof.target ? ` on <code>${esc(info.proof.target)}</code>` : ""}, fails on the broken page and passes on the fixed one</dd>
      <dt>Effect</dt><dd>${EFFECTS[info.effect]}</dd>
      <dt>Window</dt><dd>${info.size.join(" × ")} px</dd>
      <dt>Origin</dt><dd>${esc(info.origin)}</dd>
      <dt>Author</dt><dd><a href="https://github.com/${esc(info.author)}">${esc(info.author)}</a></dd>
      <dt>Source</dt><dd><a href="${REPO}/tree/main/specimens/${name}">specimens/${name}</a></dd>
    </dl>
  </details>
</div>
</div>
</main>
<nav class="next" aria-label="More bugs">
  <a href="${before.name}.html" rel="prev">Previous<span>${esc(before.info.title)}</span></a>
  <a href="${after.name}.html" rel="next">Next<span>${esc(after.info.title)}</span></a>
</nav>`,
  });
}

function frontPage(specimens) {
  const entry = ({ name, info, drawing }) => `
  <li><a href="bugs/${name}.html"><span class="drawing" aria-hidden="true">${(drawing ?? BLANK).trim()}</span>${esc(info.title)}</a></li>`;
  // The invitation takes what the last row has left, in three columns and in two
  const rest = (columns) => columns - (specimens.length % columns);
  return layout({
    title: "UI Bug Zoo: interface bugs you can try, with their fixes",
    about: "Common interface bugs as small live pages, each with the fixed version and the lines that changed. Every pair is tested in a real browser.",
    body: `<main>
<h1 class="front">Interface bugs you can try, and the lines that fix them</h1>
<ul class="bugs">${specimens.map(entry).join("")}
  <li class="invite" style="--three:${rest(3)};--two:${rest(2)}"><a href="${REPO}/blob/main/CONTRIBUTING.md"><strong>Add a bug you have met</strong> Three small files are enough, and you can write them on the GitHub website.</a></li>
</ul>
</main>`,
  });
}

let last = Promise.resolve();
/** One build after the other, because two at once would delete each other's files. */
export function build() {
  return (last = last.catch(() => {}).then(buildNow));
}

async function buildNow() {
  const all = await Promise.all((await names()).map((name) => load(name)));
  const bad = all.find((s) => s.problems.length);
  if (bad) throw new Error(`specimens/${bad.name}: ${bad.problems[0]}`);
  const place = (s) => (FIRST.includes(s.name) ? FIRST.indexOf(s.name) : FIRST.length);
  const specimens = all.sort((a, b) => place(a) - place(b)); // the others stay in alphabetical order
  await rm(DIST, { recursive: true, force: true });
  await mkdir(join(DIST, "bugs"), { recursive: true });
  await cp(join(ROOT, "site"), DIST, { recursive: true });
  await writeFile(join(DIST, "index.html"), frontPage(specimens));
  const n = specimens.length;
  await Promise.all(specimens.map(async (s, i) =>
    writeFile(join(DIST, "bugs", `${s.name}.html`), await specimenPage(s, specimens[(i + n - 1) % n], specimens[(i + 1) % n]))));
  return n;
}

const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".txt": "text/plain" };

/** The gallery on this computer. Builds again for every page, and hands out nothing but dist/. */
export function serve(port) {
  const server = createServer(async (request, response) => {
    const answer = (status, text) => response.writeHead(status, { "content-type": "text/plain; charset=utf-8" }).end(text);
    // Another website could point its own name at this computer
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? "")) return answer(403, "Only for this computer.");
    try {
      let path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      if (path.endsWith("/")) path += "index.html";
      const file = resolve(DIST, "." + path); // "..%2f" is only visible after decoding
      if (!file.startsWith(DIST + sep)) return answer(404, "Not here.");
      if (path.endsWith(".html")) await build();
      else await last.catch(() => {});
      const body = await readFile(file);
      response.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
    } catch (error) {
      if (error instanceof URIError || error.code === "ERR_INVALID_URL") answer(400, "This address is not valid.");
      else if (["ENOENT", "EISDIR"].includes(error.code)) answer(404, "Not here.");
      else answer(500, error.message);
    }
  });
  return new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", () => done(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Built dist/ with ${await build()} specimens.`);
  if (process.argv.includes("--serve")) {
    const server = await serve(Number(process.env.PORT) || 4173);
    console.log(`Open http://localhost:${server.address().port}`);
  }
}
