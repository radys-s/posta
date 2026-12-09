# Design: Pošta

The Chrome extension in `theme/` turns Gmail into Pošta, a mail app that looks like part of
an Omarchy desktop. It keeps Gmail's own layout engine (the split list and pane, the
drag handle, every menu) and repaints it.

## Where the colors come from

`theme/sync-omarchy.sh` reads the current Omarchy theme (`colors.toml`) and writes
`theme/omarchy.css` with the mode and these tokens; `gmail.css` holds a fallback for each.

| Token | Omarchy key | Used for |
|---|---|---|
| `--gt-bg` | `background` | cards: the list, the pane, toolbar, tabs |
| `--gt-backdrop` | `darker_background` (dark) or `dark_background` (light) | behind the cards |
| `--gt-fg` | `foreground` | text |
| `--gt-accent` | `accent` | compose, send, links, focus, the app mark |
| `--gt-muted`, palette | `muted`, `red` … `brown` | place and sender colors |

Everything else is mixed from those in `oklab`: `--gt-fg2` and `--gt-fg3` (secondary and
meta text), `--gt-line` and `--gt-line-strong` (hairlines), `--gt-hover` and `--gt-press`
(opaque fills on a card), `--gt-raised` (menus, dialogs, notices). Text on a filled color
(`--gt-on-accent`, `--gt-on-tone`) is black or white, whichever reads better, found with
relative color syntax: `lch(from <color> calc((50 - l) * infinity) 0 0)`.

The hook `~/.config/omarchy/hooks/theme-set.d/20-gmail-posta` (installed by
`sync-omarchy.sh --install-hook`) rewrites `omarchy.css` whenever the theme changes; Gmail
takes it on its next load.

## Places own a color

Each place has one palette color, set by `theme.js` as `data-gt-tone` and turned into
`--gt-tone` by CSS. `<html>` carries the place you are in, which becomes `--gt-place`.

| Place | Tone |
|---|---|
| Inbox (Primary tab), search | accent |
| Starred | yellow |
| Snoozed | cyan |
| Important, Promotions | orange |
| Sent, Updates | blue |
| Scheduled, Social | magenta |
| Drafts, Forums | brown |
| Purchases | green |
| Spam | red |
| All mail, Trash | muted |
| A label | one of the eight palette colors by its name, or the next free one when a label above it has that color |

The tone colors a folder's icon and count; the place colors the selected folder, the tab
pill, the unread ring around an avatar, the unread date, the selected row, toolbar hovers,
the keyboard caret and the empty-pane mark. Senders get a palette color by their address
for their avatar. Gmail's own colors stay where they mean something: label colors the user
chose, the storage bar.

## Type

- Adwaita Sans (the GTK font on the desktop) for all text, except inside messages and the
  compose editor, which keep the sender's and the writer's fonts.
- JetBrains Mono (the font of Waybar and the terminal) for numbers and small labels: dates,
  counts, the "1–50 z 155" range, date-group heads and section names (uppercase, 11 px,
  letter-spaced).
- Sizes: 14 px for list and nav text, 13 px previews, 22 px conversation subject.

## Shape and space

- Radii: cards 16 px, menus and inputs 12 px, buttons and nav items 10 px, chips 7 px,
  pills fully round.
- Rows: 12 px vertical padding, avatar 34 px at 18 px from the card edge, hover fill as a
  rounded layer inset 6 px. Tab text, date-group heads and avatars share that 18 px edge.
- The list hairline starts under the text column, never under the avatar, and disappears
  next to a filled row or at the end of a date group.

## Components worth knowing

- **App mark:** a plain outline envelope in the accent, with no tile behind it, drawn like
  the folder icons. In the header, on the loading screen and, faint, on the empty reading
  pane. Chrome's toolbar and extensions page still show the older tile from
  `theme/icons/*.png` (rendered from `theme/icons/mark.svg` in Starship's orange, #ff9f0a),
  since Chrome reads extension icons once and a bare outline would vanish on its toolbar.
- **Compose:** a flat accent button. No glow and no lift: a colored shadow under it made the
  folder column look as if it floated.
- **Messages:** every opened message sits on a card in the theme's color, never on white.
  A message that brings its own colors keeps its design but moves to the theme's side
  (`theme.js`, in OKLab): in a dark theme light surfaces turn as dark as the card, text that
  would vanish turns light, and strong colors, buttons and pictures stay. Mail a person wrote
  (`data-gt-written`) takes the theme's type at 14 px. A message wider than the pane is
  zoomed down to fit. Only the compose body stays a white sheet, because that is what the
  recipient sees.
- **Reading pane inset:** subject, avatars, body, Gmail's summary cards and the reply bar
  share one 20 px left edge. In a pane under 480 px the subject's actions move under it.
- **Header columns:** the menu stands over the app rail, the mark over compose, search starts
  on the cards' left edge at every width, and the account picture ends on their right edge
  with settings 4 px beside it.
- **Narrow windows (about 780 px, half the screen):** folders fold into an icon rail; tab
  names give way before tabs collide, and in a strip under 380 px a tab's count becomes a
  dot in its color.
- **Tab pill:** one rounded pill under the selected inbox tab, positioned with CSS anchor
  positioning (`anchor-name: --gt-tab`), so it slides between tabs.
- Gmail's sponsored strip under the Promotions list is hidden.

## Motion

Tokens: `--gt-out` (settle), `--gt-back` (slight overshoot, for things you touch),
`--gt-fast` 140 ms, `--gt-mid` 240 ms, `--gt-slow` 560 ms, `--gt-step` 28 ms between list
items.

- Launch: the first screen after Gmail loads assembles itself over about three seconds
  (`data-gt-launch` on `<html>`, removed 4 s after the loading screen leaves): menu and mark
  spin in, search grows, compose grows and scribbles, the folder column ripples top to
  bottom, toolbar and tabs drop in, rows rise with their avatars and rings, the reading pane
  settles, the storage meter fills. The motion here is long and plentiful on purpose: the theme is
  built for one person who likes it. Later screens use the short entrances below.
- Each entrance plays once. Gmail rebuilds its folders and swaps avatar cells after load;
  `theme.js` gives the new element `--gt-age` (how long ago that folder or avatar first
  showed) and every entrance delay subtracts it. A launch rule must keep the same animation
  name as the everyday rule for that element, or the everyday one starts when launch ends.

- Entrances: rows rise top first (the first 24 only), folders slide in, the conversation
  rises card by card, unread rings close in, menus drop, dialogs settle, notices bounce up.
- Feedback: folder icons spring and tilt on hover and pop when chosen; compose brightens,
  presses in and its pencil scribbles; toolbar icons spring, buttons press in; avatar and checkbox swap
  with a spring; hover actions slide in one after another; the star turns as it lights;
  reply arrows nudge; the settings gear turns; the tab pill slides and recolors.
- Only `transform`-family properties and opacity move in bulk; colors fade only on the one
  element under the pointer. Everything sits in one `prefers-reduced-motion: no-preference`
  block, so with reduced motion nothing moves and every state still shows.
