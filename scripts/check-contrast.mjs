#!/usr/bin/env node
// Contrast checker for tokens.css. No dependencies. Usage:
//   node check-contrast.mjs path/to/tokens.css [--strict]
// Reads color roles from :root and every [data-theme="x"] block (a theme inherits :root and overrides).
// Advisory by default (always exits 0). With --strict it exits 1 when any pair fails.
import { readFileSync } from "node:fs";

const file = process.argv[2];
const strict = process.argv.includes("--strict");
if (!file) {
  console.error("Usage: node check-contrast.mjs tokens.css [--strict]");
  process.exit(2);
}

// [foreground role, background role, minimum ratio, label]
const PAIRS = [
  ["--c-text", "--c-bg", 4.5, "body text on page"],
  ["--c-text", "--c-surface", 4.5, "body text on cards"],
  ["--c-text-muted", "--c-bg", 4.5, "muted text on page"],
  ["--c-text-muted", "--c-surface", 4.5, "muted text on cards"],
  ["--c-on-accent", "--c-accent", 4.5, "text on buttons"],
  ["--c-on-accent", "--c-accent-hover", 4.5, "text on hovered buttons"],
  ["--c-border", "--c-bg", 3, "borders vs page (non-text)"],
  ["--c-focus", "--c-bg", 3, "focus ring vs page (non-text)"],
  ["--c-focus", "--c-surface", 3, "focus ring vs cards (non-text)"],
];

/** Remove comments, then split top-level blocks with brace matching. Skips @-rules (@media etc). */
function topLevelBlocks(css) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  let depth = 0, start = 0, selector = "";
  for (let i = 0; i < css.length; i++) {
    const ch = css[i];
    if (ch === "{") {
      if (depth === 0) { selector = css.slice(start, i).trim(); start = i + 1; }
      depth++;
    } else if (ch === "}") {
      depth--;
      if (depth === 0) {
        if (!selector.startsWith("@")) blocks.push({ selector, body: css.slice(start, i) });
        start = i + 1;
      }
    }
  }
  return blocks;
}

function parseVars(body) {
  const vars = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();
  return vars;
}

function parseColor(v) {
  if (!v) return null;
  let m = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = h.split("").map((c) => c + c).join("");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = v.match(/^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/i);
  if (m) return [+m[1], +m[2], +m[3]];
  return null;
}

const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => {
  const [hi, lo] = lum(a) > lum(b) ? [lum(a), lum(b)] : [lum(b), lum(a)];
  return (hi + 0.05) / (lo + 0.05);
};
const hex = ([r, g, b]) => "#" + [r, g, b].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Nudge the foreground toward black or white until the ratio passes. Returns null if impossible. */
function suggest(fg, bg, min) {
  for (const target of [[0, 0, 0], [255, 255, 255]]) {
    for (let t = 0.05; t <= 1.0001; t += 0.05) {
      const c = fg.map((v, i) => Math.round(v + (target[i] - v) * t));
      if (ratio(c, bg) >= min) return { color: c, t, target };
    }
  }
  return null;
}

const blocks = topLevelBlocks(readFileSync(file, "utf8"));
const base = {};
const themes = {};
for (const { selector, body } of blocks) {
  if (selector === ":root") Object.assign(base, parseVars(body));
  const t = selector.match(/^\[data-theme=["']?([\w-]+)["']?\]$/);
  if (t) themes[t[1]] = { ...(themes[t[1]] || {}), ...parseVars(body) };
}

let failures = 0;
function check(name, vars) {
  console.log(`\n== ${name} ==`);
  for (const [fgRole, bgRole, min, label] of PAIRS) {
    const fg = parseColor(vars[fgRole]);
    const bg = parseColor(vars[bgRole]);
    if (!fg || !bg) { console.log(`  skip  ${label} (${fgRole} / ${bgRole} not a hex or rgb() color)`); continue; }
    const r = ratio(fg, bg);
    const ok = r >= min;
    console.log(`  ${ok ? "pass" : "FAIL"}  ${r.toFixed(2)}:1 (need ${min})  ${label}  ${vars[fgRole]} on ${vars[bgRole]}`);
    if (!ok) {
      failures++;
      const s = suggest(fg, bg, min);
      console.log(s ? `        nearest passing ${fgRole}: ${hex(s.color)} (report this to the user, do not apply silently)` : "        no passing foreground exists for this background; the background needs to change");
    }
  }
}

check(":root (global)", base);
for (const [name, over] of Object.entries(themes)) check(`theme: ${name}`, { ...base, ...over });

console.log(failures ? `\n${failures} pair(s) below the recommended contrast. Tell the user; they decide.` : "\nAll checked pairs pass.");
process.exit(strict && failures ? 1 : 0);
