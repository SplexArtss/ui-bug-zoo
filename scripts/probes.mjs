// Each probe answers one question about a page: does this work for the visitor?
// It returns { ok, saw }. `saw` is the sentence people read when their check fails.
const EDGE = 1; // pixels of rounding that nobody can see

// To the middle of the window, as far as the page lets you. That is the best a visitor can do.
const bring = (element) => element.evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));

export async function probe(page, proof) {
  if (proof.probe === "stays-put") return staysPut(page, proof); // has to look before anything happens
  await runSteps(page, proof.steps);
  return PROBES[proof.probe](page, proof);
}

async function runSteps(page, steps = []) {
  for (const step of steps) {
    // A real press at the place where the element is, whatever lies on top of it
    if (step.click) {
      const element = page.locator(step.click);
      await bring(element);
      const box = await element.boundingBox();
      if (!box) throw new Error(`"${step.click}" cannot be seen, so nobody can click it.`);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    } else if (step.press) await page.keyboard.press(step.press);
    else if (step.type !== undefined) await page.keyboard.type(step.type);
    else if (step.wait) await page.waitForTimeout(step.wait);
  }
  if (steps.length) await page.waitForTimeout(150);
}

const PROBES = {
  async "receives-click"(page, { target, scroll }) {
    if (scroll !== false) await bring(page.locator(target));
    return page.locator(target).evaluate((element) => {
      const box = element.getBoundingClientRect();
      const spots = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.3], [0.2, 0.7], [0.8, 0.7]];
      let free = 0;
      let cover = null;
      for (const [x, y] of spots) {
        const hit = document.elementFromPoint(box.x + box.width * x, box.y + box.height * y);
        if (hit && element.contains(hit)) free++;
        else cover ??= hit ? `<${hit.localName}${hit.id ? ` id="${hit.id}"` : hit.classList.length ? ` class="${hit.className}"` : ""}>` : "the edge of the window";
      }
      return { ok: free === spots.length, saw: free === spots.length ? "It can be reached at all 5 points." : `It can be reached at ${free} of 5 points. ${cover} is in the way.` };
    });
  },

  "text-visible": (page, { target }) =>
    page.locator(target).evaluate((element, EDGE) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const lines = [...range.getClientRects()].filter((r) => r.width && r.height);
      if (!lines.length) return { ok: false, saw: "There is no text to see." };
      let cut = 0;
      for (let box = element; box && box !== document.documentElement; box = box.parentElement) {
        const style = getComputedStyle(box);
        const r = box.getBoundingClientRect();
        const clips = (value) => value === "hidden" || value === "clip";
        for (const line of lines) {
          if (clips(style.overflowX)) cut = Math.max(cut, r.left - line.left, line.right - r.right);
          // Line boxes are taller than letters. A fifth of a line can go before letters do.
          if (clips(style.overflowY)) cut = Math.max(cut, r.top - line.top - line.height / 5, line.bottom - r.bottom - line.height / 5);
        }
      }
      return { ok: cut <= EDGE, saw: cut <= EDGE ? "The whole text can be seen." : `${Math.round(cut)} px of the text are cut off.` };
    }, EDGE),

  "fits-width": (page) =>
    page.evaluate((EDGE) => {
      // Hiding what sticks out is not a repair, so look underneath
      for (const root of [document.documentElement, document.body]) root.style.setProperty("overflow-x", "visible", "important");
      const over = document.documentElement.scrollWidth - innerWidth;
      return { ok: over <= EDGE, saw: over <= EDGE ? "Everything fits." : `The page is ${over} px wider than the window.` };
    }, EDGE),

  async "focus-visible"(page, { target }) {
    const element = page.locator(target);
    await bring(element);
    const look = async () => {
      const box = await element.boundingBox();
      const { width, height } = page.viewportSize();
      const x = Math.max(0, box.x - 8), y = Math.max(0, box.y - 8);
      const clip = { x, y, width: Math.min(width, box.x + box.width + 8) - x, height: Math.min(height, box.y + box.height + 8) - y };
      return page.screenshot({ clip, animations: "disabled" });
    };
    const before = await look();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      if (await element.evaluate((e) => e === document.activeElement)) {
        const same = before.equals(await look());
        return { ok: !same, saw: same ? "It looks exactly the same with focus." : "It looks different with focus." };
      }
    }
    return { ok: false, saw: "The Tab key never gets there." };
  },

  "has-name": async (page, { target, name }) => {
    const tree = await page.locator(target).ariaSnapshot();
    const ok = tree.split("\n")[0].includes(`"${name}"`);
    return { ok, saw: `A screen reader gets: ${tree.split("\n")[0].replace(/^- /, "")}` };
  },

  async "ends-with"(page, { target, state }) {
    const element = page.locator(target);
    const now = {
      visible: () => element.isVisible(),
      hidden: () => element.isHidden(),
      focused: () => element.evaluate((e) => e === document.activeElement),
      "focus-inside": () => element.evaluate((e) => e.contains(document.activeElement)),
    };
    const ok = await now[state]();
    return { ok, saw: ok ? `In the end it is ${state}.` : `In the end it is not ${state}.` };
  },
};

async function staysPut(page, { target, steps }) {
  const place = () => page.locator(target).evaluate((e) => ({ x: e.getBoundingClientRect().x, y: e.getBoundingClientRect().y }));
  const before = await place();
  await runSteps(page, steps);
  await page.clock.runFor(3000);
  const after = await place();
  const moved = Math.round(Math.hypot(after.x - before.x, after.y - before.y));
  return { ok: moved <= EDGE, saw: moved <= EDGE ? "It stays where it was." : `It moves by ${moved} px.` };
}
