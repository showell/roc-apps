// check_campfire.mjs loads the KavaScript campfire as the site hosts it
// (site/live/kavascript/campfire/index.html, from a file: the page needs no
// server, since its wasm module is base64 in a script) in headless Chromium,
// and fails unless the page drew: its driver's `ready` must turn true, its
// error line must stay empty, nothing may be thrown or said at the console's
// error level, and two frames a second apart must differ, so it animates.
// It saves one frame, the scene without the page's text, as campfire.png in
// the shots folder; the landing page's card picture,
// site/web/shared/kavascript-campfire.png, is one.
//
//   node site/check_campfire.mjs <page file> <shots folder>
//
// site/publish_campfire.shale runs it on the copy before committing it.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { evaluate, load, shot, sleep, tab, withBrowser } from "../tools/chromium.mjs";

const [file, shots] = process.argv.slice(2);
if (!file || !shots) {
  console.error("usage: check_campfire.mjs <page file> <shots folder>");
  process.exit(2);
}
mkdirSync(shots, { recursive: true });

// A cheap digest of the canvas's pixels, to tell two frames apart.
const DIGEST = `(() => {
  const c = document.getElementById('scene');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let h = 2166136261;
  for (let i = 0; i < d.length; i += 97) h = Math.imul(h ^ d[i], 16777619) >>> 0;
  return h;
})()`;

let failed = false;
await withBrowser(async (link) => {
  const page = await tab(link, { width: 640, height: 400 });
  const { said, thrown } = page;
  await load(link, page, "file://" + resolve(file));
  let ready = false;
  for (let i = 0; i < 100 && !ready; i++) {
    ready = await evaluate(page, "typeof ready !== 'undefined' && ready === true");
    if (!ready) await sleep(100);
  }
  const first = ready ? await evaluate(page, DIGEST) : 0;
  await sleep(1000);
  const second = ready ? await evaluate(page, DIGEST) : 0;
  const error = await evaluate(page, "document.getElementById('error').textContent");
  const info = await evaluate(page, "document.getElementById('info').textContent");
  // The saved frame is the scene alone, for a card's picture: the page's
  // title and status lines are hidden for it.
  await evaluate(page, "for (const id of ['title', 'info']) document.getElementById(id).style.visibility = 'hidden'");
  await shot(page, join(shots, "campfire.png"));
  const errors = said.filter((s) => s.level === "error").map((s) => s.text);
  console.log(`ready ${ready}; frames ${first} then ${second}; info: ${info}`);
  for (const t of thrown) console.log("thrown: " + t);
  for (const t of errors) console.log("console error: " + t);
  if (error) console.log("error line: " + error);
  if (!ready || first === second || error || thrown.length > 0 || errors.length > 0) failed = true;
});
console.log(failed ? "FAIL  the campfire did not animate cleanly" : "PASS  the campfire animates, with no error line");
process.exit(failed ? 1 : 0);
