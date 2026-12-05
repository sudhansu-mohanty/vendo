# Vendo — Learnings

A structured log of tech concepts, decisions, and "why we chose X."
At the start of each session, Claude quizzes you on this before any code is written.

Format per entry:
- **Q:** question Claude will ask
- **A:** correct answer

---

## Sprint 0 — Foundation

**Q:** What is the difference between Next.js App Router and Pages Router?
**A:** App Router uses the `app/` directory with nested `layout.tsx` files; Pages Router uses `pages/`. App Router is the modern default and eliminates repetitive layout wrapping.

**Q:** What do route groups like `(auth)` and `(main)` do?
**A:** They organize files and share layouts without changing the URL — `(auth)/login/page.tsx` becomes `/login`, not `/(auth)/login`.

**Q:** Why do we need `@supabase/ssr` in addition to `@supabase/supabase-js`?
**A:** `@supabase/ssr` lets the server (Server Components, middleware) read auth cookies so it can identify the logged-in user. `@supabase/supabase-js` alone only works on the client.

**Q:** How is shadcn/ui different from a typical component library like MUI?
**A:** shadcn/ui copies component source code directly into your project — you own and can edit every component. It is not a black-box npm dependency.

**Q:** Where does Tailwind configuration live in Tailwind v4?
**A:** There is no `tailwind.config.ts`. Config lives in `app/globals.css` via `@import`.

**Q:** What are the three packages we are installing for backend/email, and what does each do?
**A:** `@supabase/supabase-js` — Supabase client; `@supabase/ssr` — server-side auth cookie handling for Next.js; `resend` — transactional email sending.

**Q:** What is the email domain gate for Vendo, and why?
**A:** Only `@live.concordia.ca` (and possibly other Concordia domains) are allowed. This keeps the marketplace exclusive to Concordia students, which is Vendo's core differentiator.

---

---

## Session 4 — Homepage + Layout concepts

**Q:** What is `app/layout.tsx` and what does it do?
**A:** It is the root layout — a wrapper that Next.js applies to every page in the app. It is where you load fonts, set `<html>` attributes, and define the outer HTML structure. Every `page.tsx` renders inside it as `{children}`.

**Q:** Why do we use `next/font/google` instead of a plain `<link>` tag to load fonts?
**A:** `next/font/google` downloads the font at build time and self-hosts it. At runtime there is no call to Google's CDN, the font is injected as a CSS variable (`--font-bowlby`), and the browser has zero layout shift because the font is available immediately.

**Q:** What is a React Server Component and why does `page.tsx` not need `"use client"`?
**A:** Server Components render on the server and send plain HTML to the browser — no JavaScript bundle for that component is shipped. `"use client"` is only needed when a component uses browser APIs (`useState`, `useEffect`, event handlers). A static page with no interactivity is a Server Component by default and renders faster.

**Q:** How do CSS custom properties (design tokens like `--sky-wash`) get used in React inline styles?
**A:** You write them as a string value: `background: "var(--sky-wash)"`. React passes that string straight to the browser's style attribute. The browser resolves the variable by looking it up in `:root` in `globals.css`. No special React magic — it is just CSS.

**Q:** What is the difference between `position: sticky` and `position: fixed` on a navbar?
**A:** `position: fixed` removes the element from document flow and pins it to the viewport — the page content scrolls under it and you need top padding to prevent overlap. `position: sticky` keeps the element in flow and only pins it when it reaches the threshold (`top: 0`) during scroll. Sticky is simpler for navbars because it needs no extra spacing.

---

## Session 4 — CI/CD + Bug-001

**Q (BUG-001-Q1):** Why did `@import "shadcn/tailwind.css"` fail even though `shadcn` was listed in `package.json`?
**A:** The `shadcn` package at `^1.0.0` is an empty stub — it has only a bare `package.json` and no CSS files. The import resolved to `node_modules/shadcn/tailwind.css` which doesn't exist. The fix was removing the import; all the CSS variables it would have provided were already defined in the `:root` block of `globals.css`.

**Q (BUG-001-Q2):** What is the difference between `npm install` and `npm ci`, and why do we use `npm ci` in a CI pipeline?
**A:** `npm install` resolves version ranges in `package.json` and may update `package-lock.json`. `npm ci` installs exactly what is in `package-lock.json`, never updates it, fails if there is a mismatch, and is faster. In CI you want deterministic installs — the same packages every time — so `npm ci` is always the right choice there.

**Q (BUG-001-Q3):** What does the `npm run build` step in a CI pipeline catch that `npm run dev` might not surface immediately?
**A:** `next build` does a full production compile — it resolves every import, type-checks TypeScript, and processes all CSS. Broken imports, bad types, and missing env vars all fail here. `npm run dev` is lazy — it only compiles files as you visit them, so you might not notice a broken import until you open that specific page.

---

## Session 4 — TiltedGridHero component

**Q:** In Next.js App Router, can a Server Component render a Client Component? Can a Client Component render a Server Component?
**A:** Yes and no. A Server Component can import and render a Client Component — Next.js handles the boundary automatically. A Client Component cannot import a Server Component, because Client Components run in the browser and Server Components only exist on the server. The boundary is one-way: Server → Client.

**Q:** Why does `TiltedGridHero` need an explicit pixel height on its wrapper, and what breaks if you leave it as `height: auto`?
**A:** The component sizes tiles using CSS container query units `cqh` (percentage of container height) and `cqw` (percentage of container width). It sets `containerType: "size"` which requires the container to have a defined size — `height: auto` collapses `cqh` to 0, so tiles have zero height and nothing renders. You must give the wrapper a fixed height (e.g. `height: 640`).

**Q:** Why does `TiltedGridHero` inject a `<style>` tag with `@keyframes` at runtime instead of using a static CSS file?
**A:** The orbit animation maths — sweep angle, timing, visibility keypoints — depend on the container's measured pixel dimensions and the props passed in. These can't be known at build time. The component uses `useId()` to generate a unique keyframe name per instance so multiple heroes on the same page don't collide.

**Q:** What is `ResizeObserver` and why is it used here instead of a window `resize` event listener?
**A:** `ResizeObserver` fires a callback whenever a specific element changes size — not just when the window resizes. This matters because the hero could resize due to a sidebar opening, a parent layout change, or orientation change on mobile, none of which trigger `window.resize`. It is also more performant since it only watches one element.

## Bug-002 — Server/Client Component boundary

**Q (BUG-002-Q1):** What can and cannot be passed as props from a Server Component to a Client Component?
**A:** Only plain serializable values: strings, numbers, booleans, plain objects, arrays. You cannot pass functions, class instances, React components, or anything with methods. Lucide icons are React components (objects with a `render` function) — passing them as props from a Server Component throws a runtime error.

**Q (BUG-002-Q2):** What is the fix when you need to pass a component reference (like an icon) as a prop to a `"use client"` component?
**A:** Add `"use client"` to the file doing the passing. Once that file is a Client Component, all its imports and data stay on the client side — the boundary no longer applies. Alternatively, move the icon out of the data array and render it inside the Client Component directly.

**Q (BUG-002-Q3):** `app/page.tsx` had no `"use client"` directive. What was Next.js treating it as, and why did that cause a 500 error?
**A:** Next.js treated it as a Server Component (the default). It passed `icon: Search` and `icon: Tag` (Lucide components, i.e. functions) inside the `NAV_ITEMS` array to `<NotchNav>` (a Client Component). React's RSC serialization step tried to serialize those icons for the client bundle, failed because they are functions, and threw a 500. Adding `"use client"` to `page.tsx` moved the whole file to the client and removed the boundary entirely.

## Bug-003 — Scrollbar hiding

**Q (BUG-003-Q1):** You add `scrollbar-width: none` to `body` in CSS but the scrollbar is still visible. What's the most likely cause, and what's the fix?
**A:** The actual scroll container is not `body` — it's an inner element with `overflow-y: auto` (such as a layout wrapper component). Scoping scrollbar CSS to `body` only works when `body` is the scroll container. The fix is to use the universal selector `*` so every element on the page has its scrollbar hidden, regardless of which one is actually scrolling.

## Bug-004 — Web font timing and text measurement

**Q (BUG-004-Q1):** You call `getComputedTextLength()` inside a `useEffect` to measure how wide some text is, but the width comes back wrong (too small). What is the likely cause and fix?
**A:** The web font hasn't loaded yet when `useEffect` fires. The browser measures the text using a narrow system fallback font instead of the intended font, returning an incorrect (smaller) value. The fix is to wrap the measurement inside `document.fonts.ready.then(...)`, which resolves only after all fonts in the document have finished loading.

## Bug-005 — CI lint errors in third-party UI components

**Q (BUG-005-Q1):** You copy a UI component from an external source and push it. CI immediately fails with ESLint errors. What should you have done first, and what's the fastest way to find the errors before pushing?

**A:** Run `npm run lint` locally before committing. ESLint catches errors in seconds without needing a full CI run. If you can't run it locally, at minimum scan the file for `any` casts and patterns the React Compiler flags (ref mutation in render, setState at the top of an effect body).

**Q (BUG-005-Q2):** Why is `darkRef.current = dark` written directly in the render body instead of inside a `useEffect`? Isn't mutating during render bad practice?

**A:** This is the documented React pattern for keeping a ref in sync with a derived value so that callbacks (like animation loops) can read the latest value without it being listed as a dependency. If it were in a `useEffect`, the ref would be one render stale on the first tick after a prop change, breaking the animation. The React Compiler ESLint rule flags it, but the pattern is intentional and correct — hence the `eslint-disable-next-line`.

**Q (BUG-005-Q3):** When is it acceptable to use `eslint-disable-next-line` instead of refactoring the code?

**A:** When the code is correct and the lint rule is a false positive or overly strict for the specific pattern — for example, the React Compiler flagging `Math.random()` inside an event-handler callback as "called during render", or flagging a one-time mount `setMounted(true)` as a "cascading render" risk. Always add a comment explaining why the disable is intentional, so a future reader knows it was a deliberate decision and not laziness.

<!-- Add new entries below as each sprint/story is completed -->
