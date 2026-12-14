# GYM OS Motion & Surface-Effects System

All motion rules live inside `apps/web/src/app/globals.css` (`/* === MOTION SYSTEM START === */ ... /* === MOTION SYSTEM END === */`) and `apps/web/src/lib/motion-prefs.ts`.

All colors, glows, and borders derive exclusively from existing CSS variables (`--bg-canvas`, `--bg-sidebar`, `--bg-card`, `--accent-primary`, `--accent-secondary`, `--text-primary`, `--text-muted`, `--border-subtle`).

## Intensity & Accessibility
- `--motion-scale`: `1` (normal app), `0.6` (`[data-motion="calm"]` on `/superadmin`), `0` (`[data-motion="off"]` when **Reduce animations** is enabled).
- User preference is persisted under `app:v1:prefs` in `localStorage` (with automatic migration from `gymos_reduce_motion`).
- `@media (prefers-reduced-motion: reduce)` neutralizes all animations, transitions, and infinite loops.
- `@media (hover: none) and (max-width: 768px)` disables hover-only spotlight, conic borders, and grain on touch devices.

## Utility Classes — Where to Use vs. Where NOT to Use

| Class / Hook | Purpose | Where Used | Where NOT to Use |
|---|---|---|---|
| `.nav-drop`, `.header-scrolled`, `.scroll-progress-bar` | Sticky header entrance, scroll shadow/border, top 2px progress bar | `AppShell.tsx`, `superadmin/page.tsx` | Modals, nested cards |
| `.modal-backdrop-fade`, `.modal-scale-in` | Backdrop fade + `scale(0.96 -> 1)` entrance | `Modal.tsx`, mobile drawer in `AppShell.tsx` | Full-page wrappers |
| `.toast-enter`, `.toast-progress` | Toast slide-in + auto-dismiss progress bar | `Toast.tsx` | Static inline alerts |
| `.card-lift-glow`, `.edge-light`, `.spotlight-card` | Hover lift, top 1px edge highlight, pointer radial glow (`--mx`/`--my`) | `KpiGrid.tsx` | Dense data tables or form inputs |
| `.stagger-item` + `.is-visible` (`useReveal`) | Scroll-triggered fade-up (`--i` step) | `KpiGrid.tsx` | Above-the-fold modals or form fields |
| `.key-press` | Tactile `:active` press (`80ms`) | Primary/secondary buttons, tab pills, close buttons | Text links or table rows |
| `.icon-morph-bars` + `.is-open` | 3-line menu icon morphing into `X` | Mobile menu toggle in `AppShell.tsx` | Static icons |
| `.scan-line` | Horizontal sweep for active processing | Backup creation in `settings/page.tsx` | Idle buttons or tables |
| `.skeleton-shimmer` | Loading placeholder gradient sweep | `Skeleton` in `Status.tsx` | Loaded content |
| `.conic-border-card`, `.flip-card`, `.btn-fill-swipe`, `.link-border-draw`, `.text-swap`, `.arc-*`, `.text-gradient`, `.badge-pulse`, `.error-shake`, `.animate-ken-burns`, `.hero-rise`, `.grain-overlay` | Available in `globals.css` for feature/landing/SVG/feedback surfaces | Reusable CSS utility library | Dense data tables, multi-field forms |
