// Loads the broken and the fixed page into their frames. The frames are sandboxed: they can run
// scripts, but they cannot reach this page or any other address.
for (const box of document.querySelectorAll(".compare")) {
  const { font, ...pages } = JSON.parse(box.querySelector('script[type="application/json"]').textContent);
  const load = () => {
    for (const side of box.querySelectorAll("[data-side]"))
      side.querySelector("iframe").srcdoc = pages[side.dataset.side].replace("@@FONT@@", () => font);
  };

  // One page at a time. Both stay loaded, so each keeps what you did in it
  const buttons = box.querySelectorAll("[data-show]");
  for (const button of buttons)
    button.onclick = () => {
      box.dataset.shown = button.dataset.show;
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
    };
  box.querySelector(".reset").onclick = load;

  // Where there is little room the whole page gets smaller, because the bug belongs to its size
  const fit = new ResizeObserver((entries) => {
    for (const { target, contentRect } of entries)
      if (contentRect.width) target.style.setProperty("--scale", Math.min(1, contentRect.width / target.firstElementChild.width));
  });
  for (const pane of box.querySelectorAll(".pane")) fit.observe(pane);
  load();
}
