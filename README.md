# UI Bug Zoo

Common interface bugs, each with a tested fix.

Every bug is a small page that you can try, next to the same page with the fix. You see which lines changed, and a test proves in a real browser that the first page fails and the second one works.

## The first 12

| Blocked actions | Unreadable text | Lost orientation |
| --- | --- | --- |
| Cookie bar covers the submit button | Button text is cut off after translation | Long URL makes the page scroll sideways |
| Closed menu still catches clicks | Fixed card height hides the last line | Code block stretches the grid column |
| Clickable div ignores the keyboard | | Focus outline removed |
| Icon buttons have no name | | Dialog opens without moving the focus |
| Late notice shifts the button | | Sticky header covers the linked heading |

These 12 are common patterns, rebuilt from memory. From here on, bugs that somebody really met are the ones we want. The first of those is [a dialog that unlocks the page behind another one](specimens/second-dialog-unlocks-page).

## Look around

You need Node 22 or newer and Chrome, Edge or Chromium.

```
npm install
npm start
```

Open the address it prints.

## Bring one in

Each bug is a folder with three small files and, if you like, a drawing, so it makes a good first pull request. You can do it on the GitHub website without installing anything. [CONTRIBUTING.md](CONTRIBUTING.md) shows a complete example.

## What it is good for

- Showing somebody a bug instead of describing it.
- Learning what a repair looks like, line by line.
- Trying out a testing tool on pages where you know the answer.

It is not a ranking of tools or AI models. The answers are public and there are far too few pages for that. If you want one, look at [qa-bench](https://github.com/momentic-ai/qa-bench) or [GUITAR-Bench](https://arxiv.org/abs/2611.35635). For accessibility checkers there is the [audit by the UK Government Digital Service](https://alphagov.github.io/accessibility-tool-audit/).

## How the proof works

`npm run check` opens both pages three times in fresh browser windows. The broken page has to fail every time and the repaired one has to work every time. A few things do not count as a repair: removing the element, or hiding what sticks out of the page.

The pages cannot load anything from outside. In the gallery they run in a sandboxed frame.

The check says that the one described bug is gone. It does not say that the repaired page is perfect.

## License

MIT, also for everything you bring in. The font Atkinson Hyperlegible has its own license, the [SIL Open Font License](site/fonts/Atkinson-OFL.txt).
