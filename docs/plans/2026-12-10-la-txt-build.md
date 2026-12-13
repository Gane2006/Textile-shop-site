# la.txt Build — Storefront Visual System Implementation Plan

> Executed by the current agent in phase order. The user's spec (`C:\Users\ADMIN\Desktop\la.txt`)
> requires approval after every phase, so this file is updated as each phase is approved.
> Changes stay uncommitted by request.

**Goal:** Replace the Pattern Room visual layer with the typography, palette, carousel, 3D-card,
hero and motion system specified in `la.txt`, without touching backend, data, auth, admin,
cart, checkout, payments or Telegram behaviour.

**Design:** `C:\Users\ADMIN\Desktop\la.txt` (the spec is the design).
**Architecture:** Next.js 16 App Router, React 19, Tailwind v4, shadcn/base-ui primitives.
Storefront tokens are scoped under `[data-storefront]`; admin keeps its own fonts and palette.
No animation library is added: CSS transforms/transitions + IntersectionObserver cover the spec.

**Stack:** Next.js 16.1.6, React 19.2.3, Tailwind 4, `next/font/google`, Playwright, Vitest.

## Global Constraints

- Preserve all existing functionality, database connections, APIs, auth, admin dashboard,
  cart, checkout, payment and Telegram integration.
- Do not rebuild the app; do not change product data, repositories or API contracts.
- Admin layout, fonts and palette are out of scope and must stay unchanged.
- Storefront fonts: Playfair Display (headings), DM Sans (body), Outfit (navigation/buttons).
  No fourth family in the storefront; admin keeps Bricolage/Figtree/JetBrains.
- Storefront palette: Ivory `#F8F5EF`, White `#FFFFFF`, Burgundy `#641C32`,
  Dark Teal `#254B49`, Muted Gold `#B99A60`, Charcoal `#242424`; dark mode derived from it.
- No new dependencies unless a later phase proves one is required and the user approves.
- `prefers-reduced-motion` disables non-essential motion; no horizontal page overflow;
  keyboard access and 44px touch targets preserved.
- Images below the fold lazy-load; listeners, observers, timers and frames are cleaned up.
- After each phase: show files, explain, run gates, report, stop for approval.
- Do not commit, push or deploy.

## Review Focus

- Admin surfaces accidentally inheriting storefront fonts/colours.
- Serif headings at small sizes harming legibility or wrapping at 320px.
- Gold used as text on white failing contrast.
- Font swap causing layout shift or clipped navigation.
- Dark mode losing contrast on the newsletter, sale badges and footer.

## Sources

- `la.txt` sections 1, 8, 9, 10, 11 — checked 2026-12-10.
- Next.js 16 font API (`next/font/google`) — verified against the installed version and
  existing `app/layout.tsx` usage on 2026-12-10.
- WCAG contrast ratios computed from the hex values above.

## File Map

| File | Action | Responsibility |
|---|---|---|
| `app/layout.tsx` | Modify | Load Playfair Display, DM Sans, Outfit; drop unused Archivo/IBM Plex |
| `app/globals.css` | Modify | Storefront type stack, palette tokens, nav font utility |
| `components/ui/button.tsx` | Modify | Buttons use Outfit via `font-nav` |
| `components/layout/brand-logo.tsx` | Modify | Wordmark uses Outfit, not the serif heading face |
| `components/layout/store-header.tsx` | Modify | Nav/mega-menu/mobile links use Outfit |
| `components/layout/store-footer.tsx` | Modify | Footer nav links use Outfit |
| `components/storefront/category-spotlight.tsx` | Modify | “Shop” action uses Outfit |
| `app/(storefront)/page.tsx` | Modify | Section action links use Outfit |
| `e2e/design-system.spec.ts` | Create | Proves fonts, palette and dark values |

## Phase Roadmap

- **Phase 1 — inspect:** complete (dependencies, token scoping, homepage composition audited).
- **Phase 2 — typography + global design system:** complete and approved (type, palette, nav face,
  category card radius/shadow, brand strip removed, design-system spec).
- **Phase 3 — hero:** editorial copy per slide, billboard image frame, entrance animation,
  subtle image zoom, controls unchanged. Implemented; awaiting approval.
- **Phase 4 — carousels:** rails for new arrivals, trending, best sellers, departments;
  OTT card sizing, arrows, drag, autoplay, pause rules. Implemented; awaiting approval.
- **Phase 5 — 3D cards:** pointer tilt, lift, image zoom, wishlist/quick view; touch-safe.
  Implemented; awaiting approval.
- **Phase 6 — reveals + buttons:** section/card reveals, button and icon micro-interactions.
  Implemented; awaiting approval.
- **Phase 7 — responsive:** 320/390/768/1280 tuning, mobile swipe, no overflow.
- **Phase 8 — verification:** full gates, reduced motion, console, admin regression, report.

## Task 2.1: Font loading

**Files:** modify `app/layout.tsx`.

- [ ] Import `Playfair_Display`, `DM_Sans`, `Outfit`; remove `Archivo`, `IBM_Plex_Sans`.
- [ ] Add `--font-playfair`, `--font-dm-sans`, `--font-outfit` variables to `<html>`.
- [ ] Keep Bricolage, Figtree and JetBrains for admin.
- [ ] Check: `npm run typecheck`.

## Task 2.2: Storefront tokens

**Files:** modify `app/globals.css`.

- [ ] Add `--font-nav` to `@theme inline` and `--app-font-nav` to `:root` and `[data-storefront]`.
- [ ] Map storefront body/heading/nav/mono stacks to DM Sans, Playfair, Outfit.
- [ ] Replace storefront light/dark palette values with the spec palette; keep legacy aliases
  (`paper`, `chalk`, `ink`, `pattern`, `madder`, `rule`, `marigold`) mapped to the new colours.
- [ ] Add brand tokens (`burgundy`, `teal`, `gold`, `ivory`, `charcoal`) for later phases.
- [ ] Update body/heading typography rules and selection colour.
- [ ] Remove the storefront “no button shadow” override so later phases can use subtle depth.
- [ ] Check: production build CSS compiles.

## Task 2.3: Apply the nav face

**Files:** modify `components/ui/button.tsx`, `components/layout/brand-logo.tsx`,
`components/layout/store-header.tsx`, `components/layout/store-footer.tsx`,
`components/storefront/category-spotlight.tsx`, `app/(storefront)/page.tsx`.

- [ ] Add `font-nav` to the button base class.
- [ ] Wordmark, header nav, mega-menu links, announcement bar, mobile nav and footer links use
  `font-nav`.
- [ ] Section action links and the category “Shop” action use `font-nav`.
- [ ] Do not change markup structure, handlers or ARIA.

## Task 2.4: Regression test

**Files:** create `e2e/design-system.spec.ts`.

- [ ] Assert body family matches `/DM[_ ]Sans/i`, an `h2` matches `/Playfair[_ ]Display/i`,
  a nav link and a button match `/Outfit/i`.
- [ ] Assert storefront `--background` is `#F8F5EF`, `--primary` is `#641C32`,
  `--secondary` is `#254B49`, body background is `rgb(248, 245, 239)`.
- [ ] Assert dark mode switches body background away from ivory and keeps newsletter/sale
  contrast (existing test).
- [ ] Assert 320px overflow is 0.
- [ ] Run: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`,
  `npm run test:e2e` on a fresh server.

## Phase 2 Acceptance

- Storefront computes DM Sans body, Playfair Display headings, Outfit nav/buttons.
- Palette tokens and rendered colours match the spec in light and dark.
- Admin font variables are unchanged in source and scoping.
- Existing 12 Playwright tests plus the new design-system test pass.
- No console errors, no horizontal overflow at 320px, reduced motion respected.

## Phase 3: Hero animations

**Ruling (2026-12-13):** keep both supplied heroes whole in a billboard frame instead of the
planned split copy-panel, and do not crop them. OCR of `hero-slide-1.jpg` / `hero-slide-2.jpg`
shows baked-in brand, headline and CTA pixels (slide 2 even includes nav labels), so a second
copy panel would duplicate the message and cropping would remove the shop's branding. The
editorial copy sits above the billboard and changes per slide. Cost if wrong: the hero is less
dramatic than a split layout; swapping the layout later is contained to one component.

**Files:** modify `components/storefront/hero-banner.tsx`; create `e2e/hero-animation.spec.ts`.

### Task 3.1: Per-slide editorial copy

- [x] Add kicker, serif title and one-line description per slide, plus real "Shop" and
  "Explore" links; keep both image sources and their existing alt text.
- [x] Render one keyed copy block outside the slide track so only one `h1` exists in the DOM.
- [x] Keep the existing counter (`Look 01 / 02`), live region and autoplay status strings.
- [x] Keep Playfair for the title, DM Sans for body, Outfit for kicker/CTAs.

### Task 3.2: Entrance and image motion

- [x] Re-run a fade/slide-up entrance on the keyed copy block when the active slide changes.
- [x] Add a subtle scale-in-place zoom to the active billboard image, with a long ease-out.
- [x] Disable both under `prefers-reduced-motion`; transform/opacity only, no layout shift.

### Task 3.3: Controls polish, behaviour unchanged

- [x] Restyle dots as gold/ivory bars inside 44px targets; keep the two buttons, labels,
  `aria-current`, prev/next and autoplay pause/play semantics.
- [x] Hover/focus pause, manual-nav stop, 5s autoplay and reduced-motion disable stay as-is.
- [x] No horizontal overflow at 320px; no new dependency.

### Task 3.4: Regression test

- [x] `e2e/hero-animation.spec.ts`: two images stay independent; copy changes with next/dot;
  active copy has the slide-up animation; 44px controls; 320px overflow is zero.
- [x] Existing hero tests (`two independent slides`, `focus keeps paused`, `reduced motion`)
  still pass unchanged.

### Phase 3 Acceptance

- Two independent hero images, smooth transition, per-slide copy entrance, subtle zoom.
- Heading slides up, body fades in, CTA hover responds; indicators/prev/next/autoplay work.
- Reduced motion disables copy and image motion while leaving navigation usable.
- No console errors, no 320px overflow, no backend/admin/data changes.

### Phase 3 Evidence (2026-12-13)

- `npm run typecheck` and `npm run lint` clean; `npm run test` 27/27; `npm run build` succeeded;
  `npm run test:e2e` 18/18 (15 existing + 3 new hero tests).
- Computed hero: Playfair Display `h1`, DM Sans body, Outfit kicker/CTA; section
  `rgb(100, 28, 50)` in light and `rgb(42, 16, 24)` in dark; Next control 44x44; overflow 0 at
  1440/390/320; console errors 0 on every check.
- Behaviour: autoplay moved 0 -> 1 after 5.6s, hover held slide 1 for a further 5.6s, CTA
  navigated to `/categories/women`, reduced motion set image `animation-name: none` and autoplay off.
- Fixed during the task: `/categories` has no index page, so CTAs now point at `/products` and
  `/categories/women`; the primary hero CTA is a real link rather than a base-ui button role.

## Phase 4: Auto-scrolling OTT rails

**Ruling (2026-12-13):** the catalogue exposes Men, Women, Footwear and Accessories; it has no
Kids or Traditional Wear department, so the homepage renders the five collections that have
live stock (New arrivals, Trending, Best sellers, Women's edit, Men's edit) plus the existing
deals rail. Inventing empty Kids/Traditional rails would ship dead sections.

**Files:** modify `components/storefront/product-rail.tsx`, `app/(storefront)/page.tsx`,
`app/globals.css`.

### Task 4.1: Collection rails

- [x] New arrivals (newest 8), Trending (existing 6), Best sellers (most reviewed 8),
  Women's edit and Men's edit (8 each), each with a SectionHeader "View all" action.
- [x] Rails only render when the data slice is non-empty.
- [x] No product is repeated inside a rail; cross-rail repetition is normal merchandising.

### Task 4.2: OTT presentation and motion

- [x] First rail card is 80/46/28/26% at base/sm/lg/xl; following cards stay visible.
- [x] Existing 3.2s autoplay, smooth `scrollBy`, arrows, mouse drag, native touch swipe,
  arrow-key support, hover/focus pause, tab-hidden pause and manual pause.
- [x] At the end the rail smoothly winds back to the start; reduced motion disables autoplay.
- [x] Below-fold rails stagger their cards in with a 60ms cascade via data attributes.

### Task 4.3: Regression test

- [x] `e2e/phase4-6.spec.ts`: five rails, unique ids, visible arrows, prominent first card,
  autoplay, hover pause, stagger reveal.

## Phase 5: 3D product cards

**Files:** modify `components/storefront/product-card.tsx`, `app/globals.css`.

### Task 5.1: Pointer tilt

- [x] Grid cards use `perspective(1100px)`, max ±3.5deg rotateX/rotateY, driven by CSS
  variables from a rAF-throttled pointer handler; no re-render per move.
- [x] Hover lift `-4px`, image zoom `1.045`, shadow on the image frame, smooth 280ms return.
- [x] Tilt only when `(hover: hover) and (pointer: fine)`, the pointer is a mouse, no button
  is held and reduced motion is off. Touch and reduced motion stay flat.
- [x] Wishlist, quick view, compare and add-to-bag behaviour unchanged.

### Task 5.2: Regression test

- [x] `e2e/phase4-6.spec.ts`: matrix3d tilt on pointer move, settle back flat, touch context
  reports no tilt, reduced motion reports no tilt, wishlist hover scale.

## Phase 6: Scroll reveals and button motion

**Files:** modify `components/storefront/reveal.tsx`,
`components/storefront/category-spotlight.tsx`, `components/storefront/product-card.tsx`.

### Task 6.1: Reveals

- [x] `Reveal` exposes `data-reveal` / `data-revealed` while keeping SSR content visible.
- [x] Category cards each get a delayed Reveal, so the spotlight enters in sequence.
- [x] Rail cards stagger on first intersection; section headings and panels ride the section
  Reveal. Nothing animates twice on every scroll.

### Task 6.2: Button and icon feedback

- [x] Existing global button press scale and primary/outline hover styling retained.
- [x] Wishlist, quick-view and compare icons scale on hover and press, and return under
  reduced motion.

### Task 6.3: Regression test

- [x] `e2e/phase4-6.spec.ts`: rail stagger delays differ, section reveal state flips, icon
  hover scale > 1.05.

## Phase 4–6 Acceptance

- Six homepage rails (deals + five collections) auto-advance, pause on hover, support arrows,
  drag/swipe and keyboard, and never duplicate a product inside a rail.
- Cards tilt subtly with the pointer on fine-pointer devices only, with lift, shadow and zoom.
- Sections and cards reveal on first view; icons respond on hover/press; reduced motion and
  touch remove non-essential motion.
- No horizontal overflow at 1440/390/320; no console errors; no backend, data, admin, cart,
  checkout or Telegram changes.

### Phase 4–6 Evidence (2026-12-13)

- `npm run typecheck` clean, `npm run lint` clean, `npm run test` 27/27, `npm run build`
  succeeded, `npm run test:e2e` 27/27 (18 existing + 9 new).
- Computed at 1440: six rails in order, first-card widths 316.2px vs 291.8px, overflow 0,
  41 tilt cards, pointer tilt transform `matrix3d(... 0.0366 ... -3.998 ...)`.
- Computed at 390 and 320: overflow 0, first card still wider (286.4 vs 279.2; 230.4 vs 224.6).
- Light body `rgb(248, 245, 239)`, dark body `rgb(18, 16, 13)`, console errors 0 on all six
  light/dark desktop/mobile/320 captures.
- Touch context (`hasTouch`, `isMobile`, 390px) reports `(hover: hover) and (pointer: fine)`
  false and `data-tilt-enabled="false"`; reduced motion keeps `scrollLeft` at 0 and tilt flat.
- Screenshots: `C:\Users\ADMIN\AppData\Local\Temp\opencode\la-phase456\` (13 images + report).
- Fixed during the task: Playwright's role-name substring collision ("Men's edit" vs "Women's
  edit") now uses `exact: true`; the icon hover assertion reads Tailwind v4's standalone
  `scale` property instead of the transform matrix.
- Final tuning: featured card is 82/50/28/26% and the deals rail base item narrowed to
  `70/40/30/22%`, so the lead card reads as prominent on every rail including deals.
- Fixed an existing flake in `e2e/homepage.spec.ts`: the category spotlight test now waits for
  the "Shop by category" heading before reading `h3`s, so it no longer samples the empty
  streaming shell. Full suite re-run: 27/27, no retries needed.

## Phase 7: Mobile and tablet layouts

**Ruling (2026-12-13):** the full desktop header (nav + search box) moves from `md` to `lg`.
At 768px the search box measured only 53px wide squeezed beside nav, logo and icons; tablet
now uses the compact header (menu + search toggles, both 44px) and the full header from 1024px.
/Cost if wrong: tablet users lose always-visible search; mitigated by the toggle button./

**Files:** modify `components/storefront/product-card.tsx`, `components/storefront/product-rail.tsx`,
`components/layout/store-header.tsx`, `components/layout/store-footer.tsx`,
`app/(storefront)/page.tsx`, `components/storefront/product-filters.tsx`,
`components/storefront/filter-sheet.tsx`.

### Task 7.1: Touch targets

- [x] On coarse pointers, wishlist/quick-view/compare icons are 44px with adjusted offsets;
  add-to-bag is always visible (no hover needed); the brand/name link is at least 44px tall.
- [x] Colour swatches keep a 16px visual dot inside a 44px coarse / 24px desktop button.
- [x] Filter size chips and the mobile Sort/Filter bar reach 44px on coarse pointers.
- [x] Desktop keeps compact 32px icon buttons and 24px swatch buttons.

### Task 7.2: Image sizing

- [x] `ProductCard` takes an `imageSizes` prop; rails pass `88vw / 54vw / 34vw` so a ~292px
  mobile card no longer loads a 256px asset. Grid default unchanged.

### Task 7.3: Breakpoints

- [x] 320/390: no overflow, 24px+ headings, touch swipe + arrow keys on rails, no tilt.
- [x] 768: compact header, at least 2 whole rail cards visible, arrows operable by keyboard.
- [x] 1024+: full header, search box >180px, tilt enabled on fine pointers.

### Task 7.4: Regression test

- [x] `e2e/phase7-responsive.spec.ts` (8 tests): red first (6 failed: 32px wishlist, 16px
  swatches, undersized image asset, 30px filter chips, tablet header, desktop swatch), then
  green 8/8, then 16/16 on repeat-each, then full suite green.

### Phase 7 Evidence (2026-12-13)

- Screenshots: `C:\Users\ADMIN\AppData\Local\Temp\opencode\la-phase7\` — 320/390/768/1280
  home + products viewports, dark 1280 home, full-page 390/1280. Overflow 0 and console
  errors 0 in all 10 captures; 6 homepage rails, 41 cards, 24 catalogue cards.
- Page audit at 390/768 across home/products/PDP/cart/category: overflow 0, errors 0; the
  only sub-24px targets left were the announcement dismiss (fixed in Phase 8) and inline
  text links (see Phase 8 deferred minors).

## Phase 8: Verification — accessibility, performance, regression

**Files:** modify `components/storefront/product-card.tsx`, `components/layout/store-header.tsx`,
`app/(storefront)/page.tsx`; add `e2e/phase8-verification.spec.ts`.

### Task 8.1: Keyboard access (found by probe, fixed test-first)

- Probe: tabbing to the wishlist button on desktop left it at opacity 0 — an invisible
  focusable control.
- [x] Wishlist, quick-view and compare buttons get `focus-visible:opacity-100`; the
  add-to-bag bar reveals on `group-focus-within`. Compare initially missed — grep showed the
  catalogue grid uses it, so its test was added and watched red before the same fix.

### Task 8.2: Minimum target sizes

- [x] Announcement dismiss 22px → 26px at fine pointers (44px on coarse via `size-11`).
- [x] Section "View all" actions get `min-h-6` (24px; 44px on coarse pointers).

### Task 8.3: Performance pins

- [x] Homepage probe: 92 images, exactly 2 eager (both hero slides), 89 lazy. Spec pins all
  card images to `loading="lazy"` and eager count ≤ 2.
- [x] Reduced-motion and touch behaviour already pinned by `e2e/phase4-6.spec.ts`; still green.

### Task 8.4: Admin regression pin

- [x] Unauthenticated `/admin` still redirects to `/auth/sign-in?next=/admin`, renders the
  sign-in heading, with 0 overflow and 0 console errors. Admin code untouched by this build.

### Phase 8 Evidence (2026-12-13)

- Red first: keyboard test `Expected "1", Received "0"`; size test `Expected >= 24, Received 22`.
- Green after fixes: `npm run typecheck` clean, `npm run lint` clean, `npm run test` 27/27,
  `npm run build` succeeded, `npm run test:e2e` **40/40** (35 previous + 5 new), no retries.

### Deferred minors (Phase 8)

- Footer legal links and the announcement "Meet the Fit Passport" inline link are under 24px
  tall at fine pointers; they are spaced inline text links (WCAG inline-link exception) and
  reach 44px on coarse pointers.
- The filter "+N more" button is 16px tall at fine pointers (44px on coarse pointers).
- One non-card homepage image carries no `loading` attribute (browser default applies).

### Rulings (Phases 7–8)

- Header breakpoint `md` → `lg` / cost: tablet loses always-visible search; toggle remains.
- All changes stay uncommitted per user instruction (inline-execution commit step overridden
  by user instructions); mitigated by this ledger and the evidence above.
- Final review was a self-review (no subagents available in this run); a cross-model review
  is recommended before any merge.
