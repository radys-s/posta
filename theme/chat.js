// Pošta for the Google Chat frames Gmail embeds (the rail's flyout, the full Chat view).
// Chat opened on its own, at chat.google.com, keeps Google's look.
"use strict";

if (window.top !== window && new URLSearchParams(location.search).get("origin") === "https://mail.google.com") {
  for (const file of ["chat.css", "omarchy.css"]) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = chrome.runtime.getURL(file);
    link.setAttribute("blocking", "render");
    document.documentElement.append(link);
  }

  // Chat's hover and press layers are rgba(var(--gm3-sys-color-*-rgb), opacity), which needs
  // "r, g, b" numbers that CSS cannot take from a color. They come from the theme's colors
  // once the stylesheets are in.
  const RGB = { "on-surface": "--gt-fg", "on-surface-variant": "--gt-fg", "on-background": "--gt-fg", primary: "--gt-accent", secondary: "--gt-accent", "on-primary-container": "--gt-fg", "on-secondary-container": "--gt-fg" };
  const writeRgb = () => {
    const probe = document.createElement("i");
    document.documentElement.append(probe);
    const rules = Object.entries(RGB).map(([name, source]) => {
      probe.style.color = `var(${source})`;
      const parts = getComputedStyle(probe).color.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
      return parts ? `--gm3-sys-color-${name}-rgb: ${parts.slice(1).join(", ")};` : "";
    });
    probe.remove();
    const style = document.createElement("style");
    style.textContent = `:root:not(#_), :root:not(#_) * { ${rules.join(" ")} }`;
    document.documentElement.append(style);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", writeRgb, { once: true });
  else writeRgb();
}
