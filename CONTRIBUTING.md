# Contributing a bug

The best ones are bugs you really met: the form you could not send, the menu that would not close. Rebuild only the bug, not the site around it, and do not name or shame the site.

A bug is new if it breaks in a different way or needs a different repair than the ones we have. The same bug in another colour is not.

## The three files

Everything lives in one folder, for example `specimens/closed-menu-eats-clicks/`:

| File | What is in it |
| --- | --- |
| `broken.html` | The smallest page that shows the bug |
| `fixed.html` | The same page, repaired. Change only what the repair needs |
| `specimen.json` | What people should try, what happens, and how to prove it |

A fourth one, `drawing.svg`, is optional. [More about it below](#the-drawing). Without it the front page shows a plain page, and a maintainer may add a drawing later.

## On the GitHub website

1. Open the [specimens folder](specimens) and choose **Add file**, then **Create new file**. GitHub makes a copy of the project for you.
2. Type `your-bug-name/broken.html` as the name. The slash creates the folder.
3. Copy the content of a similar bug and change it. Save it to a new branch.
4. Add `fixed.html` and `specimen.json` to the same folder and the same branch.
5. Open a pull request. The check runs there and tells you in plain sentences what is missing. Before your first one it may wait until a maintainer lets it start.

## On your computer

You need Node 22 or newer and Chrome, Edge or Chromium.

```
npm install
npm run new -- your-bug-name
npm start
npm run check -- your-bug-name
```

`npm start` shows the gallery with your bug in it. Reload the page after a change.

## A complete example

```json
{
  "title": "Closed menu still catches clicks",
  "effect": "blocked",
  "size": [360, 480],
  "try": "Press Add to basket.",
  "happens": "The menu is closed, but only its opacity went to zero. It still lies on the whole page and takes the click.",
  "repair": "The closed menu also gets visibility: hidden. That takes it out of the way.",
  "origin": "The mobile menu of a small online shop. I could not order anything.",
  "author": "your-github-name",
  "proof": {
    "probe": "ends-with",
    "steps": [{ "click": "#add" }],
    "target": "#added",
    "state": "visible"
  }
}
```

- **effect** is `blocked` (something cannot be done), `unreadable` (text cannot be read) or `lost` (people lose their orientation).
- **size** is the window in which the bug shows up, width and height.
- **origin** (made up in this example) says where you met it. If you did not, say that too.

## The proof

Choose the question that your broken page answers with no and your repaired page with yes:

| `probe` | Question | Needs |
| --- | --- | --- |
| `receives-click` | Can the element be reached, or does something lie on it? | `target`, and `"scroll": false` if the page should stay where it is |
| `text-visible` | Can the whole text be seen? | `target` |
| `fits-width` | Does the page fit the window without scrolling sideways? | |
| `focus-visible` | Does the element look different when the Tab key gets there? | `target` |
| `stays-put` | Is the element still in the same place a moment later? | `target` |
| `has-name` | Does a screen reader get this name? | `target`, `name` |
| `ends-with` | Is the element in this state after the steps? | `target`, `state`: `visible`, `hidden`, `focused` or `focus-inside` |

`target` is a CSS selector that matches exactly one element in both pages.

Every probe can have `steps` that come first: `{ "click": "#open" }`, `{ "press": "Tab" }`, `{ "type": "hello" }`, `{ "wait": 500 }`. A click goes to the middle of the element, like a finger, whatever lies on top.

Your bug does not fit any of these? Open an issue. A new probe is welcome, and it is a good second pull request.

## The drawing

The front page shows a small drawing of each bug. Only the fault is red. Copy one from a similar bug and move its shapes:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
  <rect class="page" x="60" y="18" width="120" height="150" rx="4"/>
  <path class="line" d="M76 84h88"/>
  <rect class="fault" x="60" y="18" width="120" height="42" rx="4"/>
</svg>
```

Allowed are `rect`, `circle` and `path`, with these classes: `page`, `box`, `line`, `title`, `mark` for arrows and symbols, `ghost` for where something used to be, and `fault`, `fault-line`, `fault-edge` and `on-fault` for the red part. The colours come from the gallery, so the file looks black when you open it alone.

## Rules

- One bug per page and one bug per pull request.
- No libraries, no pictures or fonts from other addresses. Write `font-family: Specimen, sans-serif`, then the text is equally wide everywhere.
- 20 kB per page and 40 changed lines are the limit. Most need far less.
- Tools, AI included, are fine. You answer for what you send in: you have tried both pages and can explain the repair.
- What you bring in is published under the MIT license, with your GitHub name next to it.
- Be kind.
