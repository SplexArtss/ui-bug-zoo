// Starts a new specimen:  npm run new -- my-bug
import { access, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DIR } from "./specimens.mjs";

const name = process.argv[2] ?? "";
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) {
  console.error("Give it a name with small letters and hyphens:  npm run new -- menu-behind-video");
  process.exit(1);
}
const dir = join(DIR, name);
if (await access(dir).then(() => true, () => false)) {
  console.error(`specimens/${name} is already there.`);
  process.exit(1);
}

const page = (css) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>My page</title>
<style>
body { margin: 0; padding: 20px; font: 17px/1.4 Specimen, sans-serif; }
${css}
</style>
</head>
<body>
<button type="button" id="save">Save</button>
</body>
</html>
`;
const info = `{
  "title": "TODO: the bug in a few plain words",
  "effect": "blocked",
  "size": [360, 420],
  "try": "TODO: what the visitor should try",
  "happens": "TODO: what goes wrong and why",
  "repair": "TODO: what you changed and why it helps",
  "origin": "TODO: where you met it",
  "author": "TODO",
  "proof": { "probe": "receives-click", "target": "#save" }
}
`;
await mkdir(dir);
await writeFile(join(dir, "specimen.json"), info);
await writeFile(join(dir, "broken.html"), page("body::after { content: \"\"; position: fixed; inset: 0; }"));
await writeFile(join(dir, "fixed.html"), page("body::after { content: \"\"; position: fixed; inset: 0; pointer-events: none; }"));
console.log(`specimens/${name} is ready. Change its three files, then run:  npm run check -- ${name}`);
