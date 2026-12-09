#!/usr/bin/env bash
# Dress Gmail in the current Omarchy theme: its light or dark mode, background, text,
# accent and palette go into omarchy.css, which gmail.css loads after itself. Gmail picks
# it up on its next load; the extension does not need a reload. Without omarchy.css,
# Gmail follows the browser's mode in Pošta's own colors.
#
#   sync-omarchy.sh                  write omarchy.css now
#   sync-omarchy.sh --install-hook   also rerun it whenever the Omarchy theme changes
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
colors="${OMARCHY_STATE_DIR:-$HOME/.local/state/omarchy/current}/theme/colors.toml"

# Without a theme to read, omarchy-theme-color still answers "dark" for the mode, which
# would replace a good omarchy.css with an empty dark one.
command -v omarchy-theme-color >/dev/null || { echo "omarchy-theme-color not found; omarchy.css left as it was." >&2; exit 1; }
[[ -f $colors ]] || { echo "No Omarchy theme at $colors; omarchy.css left as it was." >&2; exit 1; }

if [[ ${1:-} == --install-hook ]]; then
  hook="$HOME/.config/omarchy/hooks/theme-set.d/20-gmail-posta"
  mkdir -p "$(dirname "$hook")"
  printf '#!/bin/bash\n# Pošta: Gmail takes on the new Omarchy theme. Installed by sync-omarchy.sh --install-hook.\n%q\n' \
    "$here/sync-omarchy.sh" >"$hook"
  chmod 755 "$hook"
fi

color() { omarchy-theme-color --file "$colors" "$1" 2>/dev/null || true; }

# Omarchy's own rule: mode in colors.toml, a light.mode marker, or the background's luminance.
mode=$(color mode)
[[ $mode == light ]] && dark=0 || { mode=dark; dark=1; }
# Behind the cards: the darkest background in dark themes, the next shade in light ones.
(( dark )) && backdrop=darker_background || backdrop=dark_background

{
  printf '/* The current Omarchy theme for Pošta. Written by sync-omarchy.sh; do not edit. */\n'
  printf ':root:not(#_) {\n  color-scheme: %s;\n  --gt-dark: %s;\n' "$mode" "$dark"
  # Token <- colors.toml key. A key the theme lacks keeps gmail.css's value, which for
  # orange and brown is mixed from the theme's other colors.
  for pair in bg:background backdrop:$backdrop fg:foreground muted:muted accent:accent selection:selection \
    red:red orange:orange yellow:yellow green:green cyan:cyan blue:blue magenta:magenta brown:brown; do
    value=$(color "${pair#*:}")
    [[ $value =~ ^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$ ]] && printf '  --gt-%s: %s;\n' "${pair%%:*}" "$value"
  done
  printf '}\n'
} >"$here/omarchy.css.tmp"
mv "$here/omarchy.css.tmp" "$here/omarchy.css"
echo "Gmail now wears the Omarchy theme in $mode mode."
