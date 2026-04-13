# Style Binder

A Figma plugin that scans your selection (or the entire page) for unbound text nodes and corner-radius shapes, then lets you bulk-bind them to text styles or number variables in one click.

**Two tabs:**

- **Text Styles** — groups text nodes by their raw font properties (family, style, size, line-height, letter-spacing, alignment), shows bound/unbound counts, lets you pick a style and bind the whole group at once.
- **Corner Radius** — groups frames and shapes by their corner radii (TL/TR/BL/BR), supports three bind modes: all-corners, axis-pair (LR + TB), or individual per-corner variable assignment.

Both tabs work with local styles/variables and connected team-library styles/variables.

---

## Quick start (agent)

```bash
# 1. Clone
git clone https://github.com/eikonoikari1/figma-style-binder.git
cd figma-style-binder

# 2. Install deps
npm install

# 3. Build (outputs dist/main.js and dist/ui.html)
npm run build

# 4. Load in Figma Desktop
#    Plugins → Development → Import plugin from manifest…
#    Select: figma-style-binder/manifest.json
```

Then open any Figma file, select some layers (or nothing to scan the whole page), and run **Style Binder** from Plugins → Development.

---

## Development

```bash
npm run dev          # watch mode — rebuilds on every file change
npm test             # vitest unit tests
npm run test:watch   # watch mode for tests
```

The plugin has two independently compiled entry points:

| Entry | Compiler | Output |
|---|---|---|
| `src/main.ts` | esbuild | `dist/main.js` — runs in Figma's plugin sandbox |
| `src/ui.tsx` | Vite + vite-plugin-singlefile | `dist/ui.html` — the React UI embedded in a single HTML file |

After any change to `src/main.ts`, reload the plugin in Figma (right-click canvas → Plugins → Development → Reload plugin).

---

## Project structure

```
src/
  main.ts              Plugin main thread — scans nodes, applies bindings
  ui.tsx               React UI entry point
  App.tsx              Root component with Tabs (Text | Corner Radius)
  types.ts             Shared message types between main ↔ UI threads
  components/
    TextTab.tsx        Text styles tab
    RadiusTab.tsx      Corner radius tab
    ui/                shadcn-style primitive components (Tabs, Select, …)
  lib/
    scanTextNodes.ts   Walk page/selection, extract TextNodeInfo[]
    scanCornerRadius.ts  Walk page/selection, extract CornerRadiusNodeInfo[]
    groupTextNodes.ts  Group by any combination of font properties
    groupCornerRadius.ts  Group by radius signature
    utils.ts           clsx/tailwind-merge helper
manifest.json          Figma plugin manifest
```

---

## Stack

- React 18 + TypeScript
- Tailwind CSS + PostCSS
- Framer Motion (tab transitions)
- esbuild (plugin main thread)
- Vite + vite-plugin-singlefile (UI)
- Vitest (tests)
- `@figma/plugin-typings`
