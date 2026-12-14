# RESPONSIVE_RULES.md — Mandatory Shared Architecture

Every new page, section, template, modal, form, and component MUST follow these rules:

1. **Shared `.container`, Heading, Header & Bottom Nav Only**
   - Every new page and section uses `.container` (`<Container>`), the shared heading styles (`h1..h4`, `.r-h1`..`.r-h3`), and the shared `<LuxurySiteHeader />`, `<LuxuryMobileBottomHeader />`, and `<LuxurySiteFooter />`.
   - Never add custom per-page horizontal padding/margins (`px-[80px]`, `pl-[100px]`, `max-w-5xl`/`max-w-7xl`) that misalign header, headings, and footer. Header, first heading, content, footer, and bottom bar share the exact same `.container` left edge (`clamp(16px, 5vw/5cqw, 64px)`).

2. **Never Break Words Mid-Word**
   - Headings must wrap ONLY between words (`overflow-wrap: break-word; word-break: normal; hyphens: manual; text-wrap: balance; max-width: 100%; line-height: 1.1;`).
   - NEVER add `word-break: break-all` (`break-all`) or `overflow-wrap: anywhere` anywhere in headings or UI text.
   - Text columns inside flex/grid rows require `min-width: 0; flex: 1 1 100%; width: 100%;`.

3. **Zero Ellipsis Truncation on Names, Headings, or Nav Labels**
   - NEVER put `text-overflow: ellipsis`, Tailwind `truncate`, or `overflow: hidden` on gym names, headings, or bottom-nav labels.

4. **No Hamburger Menu Toggle**
   - Public site navigation uses the single-row desktop nav when it fits (`ResizeObserver`), and the shared 5-column bottom navigation bar (`MOBILE_NAV = "bottom-bar"`) on phones and tablets.
   - NEVER add a hamburger button or mobile drawer toggle (`lux-mobile-burger`, `icon-morph-bars`) to public pages or templates.

5. **Dynamic Viewports, Touch Targets & Forms**
   - Use `100dvh` / `90dvh` / `svh` (never raw `100vh`) and respect `env(safe-area-inset-*)`.
   - All interactive touch controls must be `>= 44x44px` (`min-height: 44px`); form inputs use `>= 16px` font size and `48px` height (`r-form-control`) on phones.

6. **Automated Verification**
   - Run `node scripts/check-css-rules.mjs` and `node scripts/responsive-audit.mjs` before finishing any UI work.
