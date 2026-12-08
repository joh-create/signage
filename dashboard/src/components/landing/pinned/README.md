# Pinned cinematic hero

Files: `PinnedHero.tsx` (markup), `pinned-hero.css`, `useHeroScroll.ts` (all GSAP), `heroConfig.ts` (every tunable).
Used in `src/pages/Landing.tsx` in place of the old hero. Lenis comes from `kit.tsx`; the hook syncs it to ScrollTrigger.

- **Feel / timing**: `heroConfig.ts` → `PIN_VH`, `SCRUB`, `T` (timeline windows), `CARDS` (fly-out targets, parallax), `GHOST`, `HEADLINE_PUSH`, `ENTRY`.
- **Colours**: `HERO_COLORS` (blue, pink, black).
- **Font**: `HERO_FONT`. Anton is loaded in `dashboard/index.html`.
- **Copy**: `COPY`, `STATS`, `COUNTRIES`.
- **Cards**: CSS ad art (the `CARDS` array in `PinnedHero.tsx`).
- Below 1024px: 2 cards, 220vh pin, distances x0.6. Reduced motion: no GSAP, `.ph--static` layout.
