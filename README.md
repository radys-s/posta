# Pošta

Gmail, dressed as a desktop mail app. Pošta is a small Chrome extension that repaints
Gmail in the colors and fonts of the current [Omarchy](https://omarchy.org) theme, gives
it calm card layouts and adds a lot of motion. It keeps Gmail's own layout engine (the
list, the reading pane, every menu) and only changes how it looks.

- **Theme colors.** `sync-omarchy.sh` reads the active Omarchy theme and writes
  `omarchy.css`. Without it, Pošta follows the browser's light or dark mode in its own colors.
- **Mail that fits the theme.** Plain written mail gets the theme's type and colors.
  Designed newsletters keep their look, with colors adapted for a dark background.
- **Motion.** The first screen assembles itself over a few seconds; later screens use
  short entrances. Everything respects `prefers-reduced-motion`.

## Install

1. Clone this repo.
2. Optional, on Omarchy: `theme/sync-omarchy.sh --install-hook` writes `omarchy.css` now
   and again whenever you switch themes.
3. In Chrome, open `chrome://extensions`, turn on Developer mode, choose
   **Load unpacked** and pick the `theme/` folder.
4. Open Gmail.

Requires Chrome 138 or newer.

## Develop

- `node --test theme/` runs the tests for the color and layout logic in `theme.js`.
- `design/inbox-mock.html` is the static mock the design started from. Everyone in it is
  invented.
- `DESIGN.md` explains the tokens, the layout rules and the motion.

## License

MIT
