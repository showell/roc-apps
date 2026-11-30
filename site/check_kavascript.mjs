// check_kavascript.mjs loads each KavaScript page as the site hosts it
// (site/live/kavascript/<name>/index.html, from a file: the pages need no
// server, since each wasm module is base64 in a script) in headless
// Chromium, and fails unless every page drew: after a few seconds its canvas
// must hold a non-blank pixel, its error line (if it has one) must be empty,
// and nothing may be thrown or said at the console's error level. It saves
// one frame of each as <name>.png in the shots folder, <name> being the
// page's folder; the landing page's card picture,
// site/web/shared/kavascript-campfire.png, is campfire's.
//
//   node site/check_kavascript.mjs <shots folder> <page file>...
//
// site/publish_kavascript.shale runs it on the copies before committing them.
import { mkdirSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { evaluate, load, shot, sleep, tab, withBrowser } from "../tools/chromium.mjs";

const [shots, ...files] = process.argv.slice(2);
if (!shots || files.length === 0) {
  console.error("usage: check_kavascript.mjs <shots folder> <page file>...");
  process.exit(2);
}
mkdirSync(shots, { recursive: true });

// Whether the page's first canvas holds any pixel that isn't blank.
const DRAWN = `(() => {
  const c = document.querySelector('canvas');
  if (!c) return false;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  for (let i = 0; i < d.length; i += 4 * 37) if (d[i] || d[i + 1] || d[i + 2]) return true;
  return false;
})()`;

let failed = false;
await withBrowser(async (link) => {
  for (const file of files) {
    const name = basename(dirname(resolve(file)));
    const page = await tab(link, { width: 1280, height: 720 });
    const { said, thrown } = page;
    await load(link, page, "file://" + resolve(file));
    let drawn = false;
    for (let i = 0; i < 50 && !drawn; i++) {
      await sleep(100);
      drawn = await evaluate(page, DRAWN);
    }
    await sleep(1000);
    const error = await evaluate(page, "(document.getElementById('error') || {}).textContent || ''");
    await shot(page, join(shots, name + ".png"));
    const errors = said.filter((s) => s.level === "error").map((s) => s.text);
    const bad = !drawn || error || thrown.length > 0 || errors.length > 0;
    console.log(`${bad ? "FAIL" : "PASS"}  ${name}: drawn ${drawn}`);
    for (const t of thrown) console.log(`  thrown: ${t}`);
    for (const t of errors) console.log(`  console error: ${t}`);
    if (error) console.log(`  error line: ${error}`);
    if (bad) failed = true;
  }
});
process.exit(failed ? 1 : 0);
