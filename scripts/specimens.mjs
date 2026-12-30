// Reads the specimens and finds what is wrong with their files. No browser needed.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const DIR = join(ROOT, "specimens");

export const EFFECTS = {
  blocked: "Blocked actions",
  unreadable: "Unreadable text",
  lost: "Lost orientation",
};

const TEXTS = { title: 80, try: 200, happens: 400, repair: 400, origin: 300, author: 39 };
const KEYS = [...Object.keys(TEXTS), "effect", "size", "proof"];

/** What each probe needs in `proof`, besides `probe` and the optional `steps`. */
const PROBES = {
  "receives-click": { need: ["target"], may: ["scroll"] },
  "text-visible": { need: ["target"] },
  "fits-width": { need: [] },
  "focus-visible": { need: ["target"] },
  "stays-put": { need: ["target"] },
  "has-name": { need: ["target", "name"] },
  "ends-with": { need: ["target", "state"] },
};
const STATES = ["visible", "hidden", "focused", "focus-inside"];
// Drawings become part of the gallery page, so only plain shapes get in
const SHAPE = /<(?:rect|circle|path)(?: (?:x|y|width|height|rx|cx|cy|r|d)="[\w .,-]*"| class="(?:page|box|line|title|ghost|mark|fault|fault-line|fault-edge|on-fault)")*\s*\/>/g;
const STEPS = ["click", "press", "type", "wait"];

export async function names() {
  const entries = await readdir(DIR, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

export async function load(name, dir = DIR) {
  const read = (file) => readFile(join(dir, name, file), "utf8").then((t) => t.replace(/\r\n/g, "\n"), () => null);
  const [json, broken, fixed, drawing] = await Promise.all(["specimen.json", "broken.html", "fixed.html", "drawing.svg"].map(read));
  const specimen = { name, broken, fixed, drawing, info: null, problems: [] };
  for (const [file, text] of Object.entries({ "specimen.json": json, "broken.html": broken, "fixed.html": fixed }))
    if (text === null) specimen.problems.push(`${file} is missing.`);
  if (json !== null) {
    try {
      specimen.info = JSON.parse(json);
    } catch (error) {
      specimen.problems.push(`specimen.json is not valid JSON: ${error.message}`);
    }
  }
  if (!specimen.problems.length) specimen.problems.push(...inspect(specimen));
  return specimen;
}

function inspect({ name, info, broken, fixed, drawing }) {
  const problems = [];
  const say = (text) => problems.push(text);
  if (!info || typeof info !== "object" || Array.isArray(info)) return ["specimen.json must contain one object."];

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) say("The folder name may only use small letters, digits and single hyphens.");
  for (const key of Object.keys(info)) if (!KEYS.includes(key)) say(`specimen.json has an unknown entry "${key}".`);
  for (const [key, max] of Object.entries(TEXTS)) {
    const value = info[key];
    if (typeof value !== "string" || !value.trim()) say(`"${key}" needs a text.`);
    else if (value.length > max) say(`"${key}" has ${value.length} characters, ${max} is the limit.`);
    else if (/^TODO/.test(value)) say(`"${key}" still says TODO.`);
  }
  if (typeof info.author === "string" && !/^[a-z\d](?:[a-z\d]|-(?=[a-z\d]))*$/i.test(info.author)) say('"author" must be a GitHub user name, without @.');
  if (!Object.hasOwn(EFFECTS, info.effect)) say(`"effect" must be one of: ${Object.keys(EFFECTS).join(", ")}.`);
  const [w, h] = Array.isArray(info.size) ? info.size : [];
  if (!(Number.isInteger(w) && Number.isInteger(h) && info.size.length === 2 && w >= 280 && w <= 1280 && h >= 200 && h <= 900))
    say('"size" must be [width, height], from [280, 200] to [1280, 900].');
  problems.push(...inspectProof(info.proof));

  for (const [file, html] of [["broken.html", broken], ["fixed.html", fixed]]) {
    if (html.length > 20_000) say(`${file} is larger than 20 kB. Take away what the bug does not need.`);
    if (!/^<!doctype html>/i.test(html.trim())) say(`${file} must begin with <!doctype html>.`);
    if (!/<html[^>]*\slang=/i.test(html)) say(`${file} needs a language, for example <html lang="en">.`);
    if (!/<head>/i.test(html)) say(`${file} needs a plain <head>.`);
    if (!/<title>[^<]+<\/title>/i.test(html)) say(`${file} needs a <title>.`);
    if (/<(iframe|object|embed|base)\b|http-equiv/i.test(html)) say(`${file} may not use iframe, object, embed, base or http-equiv.`);
  }
  if (drawing !== null) {
    const shapes = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 240 180">(.*)<\/svg>$/s.exec(drawing.trim())?.[1];
    if (shapes === undefined) say('drawing.svg must be one <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">.');
    else if (shapes.replace(SHAPE, "").trim()) say("drawing.svg may only contain rect, circle and path with the classes from CONTRIBUTING.md.");
    if (drawing.length > 4_000) say("drawing.svg is larger than 4 kB. A few shapes are enough.");
  }
  if (broken === fixed) say("broken.html and fixed.html are the same.");
  else {
    const changed = diff(broken, fixed).filter((line) => line.sign !== " ").length;
    if (changed > 40) say(`The two pages differ in ${changed} lines, 40 is the limit. Only the repair should differ.`);
  }
  return problems;
}

function inspectProof(proof) {
  if (!proof || typeof proof !== "object") return ['"proof" is missing.'];
  const rule = Object.hasOwn(PROBES, proof.probe) && PROBES[proof.probe];
  if (!rule) return [`"proof.probe" must be one of: ${Object.keys(PROBES).join(", ")}.`];
  const problems = [];
  const known = ["probe", "steps", ...rule.need, ...(rule.may ?? [])];
  for (const key of rule.need) if (typeof proof[key] !== "string" || !proof[key]) problems.push(`The probe "${proof.probe}" needs "${key}".`);
  for (const key of Object.keys(proof)) if (!known.includes(key)) problems.push(`The probe "${proof.probe}" does not know "${key}".`);
  if (proof.probe === "ends-with" && !STATES.includes(proof.state)) problems.push(`"proof.state" must be one of: ${STATES.join(", ")}.`);
  if (proof.scroll !== undefined && proof.scroll !== false) problems.push('"proof.scroll" can only be false.');
  if (proof.steps !== undefined && !Array.isArray(proof.steps)) return [...problems, '"proof.steps" must be a list.'];
  for (const step of proof.steps ?? []) {
    const [kind, ...rest] = Object.keys(step ?? {});
    const value = step?.[kind];
    if (!STEPS.includes(kind) || rest.length) problems.push(`Each step needs exactly one of: ${STEPS.join(", ")}.`);
    else if (kind === "wait" ? !(value > 0 && value <= 3000) : typeof value !== "string") problems.push(`The step "${kind}" has a wrong value.`);
  }
  if ((proof.steps?.length ?? 0) > 20) problems.push("20 steps are the limit.");
  return problems;
}

/** Line by line difference: [{ sign: " " | "-" | "+", text }] */
export function diff(before, after) {
  const a = before.trimEnd().split("\n");
  const b = after.trimEnd().split("\n");
  const best = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i][j] = a[i] === b[j] ? best[i + 1][j + 1] + 1 : Math.max(best[i + 1][j], best[i][j + 1]);
  const lines = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) lines.push({ sign: " ", text: a[i++] }), j++;
    else if (i < a.length && (j === b.length || best[i + 1][j] >= best[i][j + 1])) lines.push({ sign: "-", text: a[i++] });
    else lines.push({ sign: "+", text: b[j++] });
  }
  return lines;
}

let font;
export async function fontData() {
  font ??= (await readFile(join(ROOT, "site/fonts/atkinson.woff2"))).toString("base64");
  return "data:font/woff2;base64," + font;
}

/** The page as visitors and tests get it: same font everywhere, no way to reach other addresses. */
export function enclose(html, fontUrl, extra = "") {
  const policy = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; font-src data:";
  const head = `<meta http-equiv="Content-Security-Policy" content="${policy}">${extra}<style>@font-face{font-family:Specimen;font-weight:200 800;src:url(${fontUrl})}</style>`;
  return html.replace(/<head>/i, () => `<head>${head}`);
}
