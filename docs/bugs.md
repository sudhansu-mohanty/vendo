# Vendo — Bug Log

A record of every bug encountered, what caused it, how it was fixed, and what to learn from it.
Added to `LEARNINGS.md` after each entry for quiz coverage.

---

## BUG-001 — `@import "shadcn/tailwind.css"` cannot be resolved

**Date:** 2026-11-15
**Severity:** Blocking — dev server and build both fail
**Symptom:** CSS build error: cannot resolve module `shadcn/tailwind.css`

### What happened

`app/globals.css` contained:

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";  ← this line
```

Tailwind's CSS processor tried to resolve `shadcn/tailwind.css` from `node_modules/shadcn/tailwind.css`. The `shadcn` package was present in `package.json` as a devDependency at `^1.0.0`, but that version is an **empty stub** — it has no CSS files, only a bare `package.json` and `index.js`.

### Root cause

`shadcn@1.0.0` on npm is a placeholder package, not the real shadcn CLI (which ships under higher versions). The `npx shadcn@latest init` command injected `@import "shadcn/tailwind.css"` into `globals.css` expecting a newer real package, but `package.json` locked it to the stub at `^1.0.0`.

Additionally, all the CSS variables that `shadcn/tailwind.css` would have provided (`--background`, `--foreground`, etc.) were already defined inline in the `:root` block of `globals.css` — making the import both broken and redundant.

### Fix

Removed the broken import line from `app/globals.css`:

```css
@import "tailwindcss";
@import "tw-animate-css";
/* @import "shadcn/tailwind.css" — removed: stub package, vars already in :root */
```

No styles were lost. The `:root` block below already defined every variable the import would have provided.

### Prevention

Created `.github/workflows/ci.yml` — runs `npm ci` → `npm run lint` → `npm run build` on every push and PR. A broken CSS import would have been caught at the build step before anyone ran the dev server.

### Questions added to LEARNINGS.md

- BUG-001-Q1, BUG-001-Q2, BUG-001-Q3

---

## BUG-002 — Lucide icon components cannot be passed from Server to Client Component

**Date:** 2026-11-17
**Severity:** Blocking — 500 error, page fails to render

**Symptom:**
```
Only plain objects can be passed to Client Components from Server Components.
{id: "browse", label: "Browse", icon: {$$typeof: ..., render: ...}}
Error: Functions cannot be passed directly to Client Components unless you explicitly expose it by marking it with "use server".
```

### What happened

`app/page.tsx` was a Server Component (no `"use client"` directive). It defined `NAV_ITEMS` with `icon: Search` and `icon: Tag` from `lucide-react`, then passed the array as a prop to `<NotchNav>`, which is a `"use client"` component.

React's Server/Client boundary only allows **plain serializable data** (strings, numbers, plain objects, arrays) to cross from server to client via props. Lucide icons are React components — objects with a `render` function — which are not serializable.

### Root cause

Missing `"use client"` on `app/page.tsx`. Because the file had no directive, Next.js treated it as a Server Component. As soon as it tried to pass a component reference (the icon) across the RSC boundary to a Client Component, React threw.

### Fix

Added `"use client"` to the top of `app/page.tsx`:

```tsx
"use client";
// rest of file...
```

Since `page.tsx` uses inline SVG icons, Lucide icons in nav items, and will eventually use state/event handlers, it belongs on the client.

### Prevention

Any file that passes component references, functions, or class instances as props to a `"use client"` component must itself be a Client Component (or move the data-with-components definition into the client file). Rule of thumb: if a prop contains anything other than a primitive or plain object, the parent must be `"use client"`.

### Questions added to LEARNINGS.md

- BUG-002-Q1, BUG-002-Q2, BUG-002-Q3

---

## BUG-003 — Hiding scrollbar on `html`/`body` had no effect

**Date:** 2026-11-21
**Severity:** Minor — cosmetic, scrollbar still visible despite CSS

**Symptom:** Added `scrollbar-width: none` and `::-webkit-scrollbar { display: none }` to `html` and `body` in `globals.css`, but the scrollbar remained visible on the page.

### What happened

The scrollbar CSS was scoped to `html` and `body`. However, the actual scrolling element was an inner `div` inside `NotchNav` (`adaptive-notch-navigation-bar.tsx`) which has the class `overflow-y-auto`. That div — not `html` or `body` — was the scroll container the browser rendered a scrollbar for.

### Root cause

A common misconception: the browser scrollbar always lives on `body` or `html`. In reality, **any element with `overflow: auto` or `overflow: scroll` and content taller than its height gets its own scrollbar**. `NotchNav` creates an `overflow-y-auto` content wrapper, making that div the scroll container for the page content.

### Fix

Changed the target from `html, body` to the universal selector `*`:

```css
* {
  -ms-overflow-style: none;
  scrollbar-width: none;
}
*::-webkit-scrollbar {
  display: none;
}
```

This covers every element on the page, regardless of which one is the scroll container.

### Prevention

When hiding scrollbars, always use `*` unless you have a specific reason to scope it. Scoping to `html`/`body` only works when those elements are confirmed to be the scroll containers — which is not the case when a layout component creates its own scroll wrapper.

### Questions added to LEARNINGS.md

- BUG-003-Q1

---

## BUG-004 — SVG text panels overlapping on the squiggly marquee

**Date:** 2026-11-21
**Severity:** Visual — both marquee panels rendered on top of each other

**Symptom:** The two scrolling text panels overlapped in the middle of the orange ribbon, making the text illegible.

### What happened

`getComputedTextLength()` was called inside `useEffect` on mount — before the Pacifico web font had finished loading. The browser used a narrow system fallback font to measure the text, returning a `phraseLength` far smaller than the actual Pacifico advance width. `gap = max(L, phraseLength)` therefore fell back to path length `L`, which was much shorter than the real phrase width. Panel 2 started well inside panel 1's visible text, causing the overlap.

### Root cause

Web fonts load asynchronously. `useEffect` fires synchronously after the first render — the font is not guaranteed to be available yet. `getComputedTextLength()` silently uses whatever font is currently loaded (the fallback), not the intended font.

### Fix

Wrapped the entire measurement + animation setup inside `document.fonts.ready.then(...)`, which resolves only after all fonts in the document have loaded. This ensures `getComputedTextLength()` uses Pacifico and returns an accurate advance width.

```ts
document.fonts.ready.then(() => {
  const phraseLength = temp.getComputedTextLength() // now uses Pacifico ✓
  const gap = Math.max(L, phraseLength)
  // start rAF loop...
})
```

A `cancelled` flag is set in the cleanup function so the async callback does nothing if the component unmounts before fonts finish loading.

### Prevention

Any time you measure text geometry (`getComputedTextLength`, `getBoundingClientRect` on text, canvas `measureText`) and the element uses a web font, gate the measurement behind `document.fonts.ready` or `FontFaceSet.load()`. Never assume fonts are available on first render.

### Questions added to LEARNINGS.md

- BUG-004-Q1

---

## BUG-005 — CI lint errors in third-party UI components (liquid-glass-navbar, page-transition)

**Date:** 2026-12-05
**Severity:** Blocking — CI failed on every push since the components were added

**Symptom:** `npm run lint` exited with code 1 on every push. 10 ESLint errors across two files:
- `components/ui/liquid-glass-navbar.tsx` (9 errors)
- `components/ui/page-transition.tsx` (1 error)

### What happened

Two copy-pasted third-party UI components were added to the repo without being linted locally first. They contained patterns that the project's ESLint config (which includes `eslint-plugin-react-compiler` and `@typescript-eslint`) flags as errors.

### Root cause

**`@typescript-eslint/no-explicit-any` (5 errors):**
- `(CSS as any).supports` — the `CSS` global has a known, typeable interface
- `(window as any).webkitAudioContext` — vendor-prefixed API, typeable with a local interface
- `ref={navRef as any}` — unnecessary cast; `React.useRef<HTMLElement>` is directly assignable to a `<nav>` ref
- `{...(props as any)}` on `<a>` and `<button>` — TypeScript can't reconcile the generic `HTMLElement` ref callback with the element-specific ref type, so the original author cast the whole spread

**`react-hooks/refs` (2 errors):**
- `darkRef.current = dark` and `measureRef.current = measure` written directly in the render body. The React Compiler lint rule flags this, but this is the documented React pattern for keeping a ref in sync with a prop/derived value so effects can read it without going stale.

**`react-hooks/set-state-in-effect` (2 errors):**
- `setRefract(supportsRefraction())` — one-time browser capability check called synchronously at the top of a `useEffect`
- `setMounted(true)` — classic mount-detection pattern inside a `useLayoutEffect`
Both are intentional and correct; the React Compiler rule is overly strict here.

**`react-hooks/purity` (1 error):**
- `Math.random()` flagged as an impure call during render. The call is inside `plip()`, which is only ever invoked from click handlers — not during render. False positive from the compiler analysis.

### Fix

- `(CSS as any)` → `(CSS as unknown as { supports?: (a: string, b: string) => boolean })`
- `(window as any).webkitAudioContext` → `(window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext`
- `ref={navRef as any}` → `ref={navRef}` (no cast needed)
- For `<a>` and `<button>` prop spread: added `// eslint-disable-next-line @typescript-eslint/no-explicit-any` above each line
- For the four react-compiler false positives: added `// eslint-disable-next-line <rule>` above each line

### Prevention

- Always run `npm run lint` locally before committing third-party components
- When adding copied UI components, scan for `any` casts and replace with proper types before committing
- `eslint-disable-next-line` is acceptable for intentional React patterns the compiler can't statically prove safe — but add a comment explaining why

### Questions added to LEARNINGS.md

- BUG-005-Q1, BUG-005-Q2, BUG-005-Q3

---

<!-- Add new bug entries below in the same format -->
