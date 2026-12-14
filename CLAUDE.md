# CLAUDE.md — Project Engineering & Responsive Guardrails

## Mandatory Shared Responsive Architecture (`RESPONSIVE_RULES.md`)
Every new page and section uses `.container`, the shared heading styles, and the shared header and bottom nav. Never add `word-break: break-all`, `overflow-wrap: anywhere` on headings, ellipsis on names or nav labels, fixed horizontal padding, raw `100vh`, or a hamburger menu.

- **Data Safety**: Follow all ABSOLUTE DATA-SAFETY RULES (zero automatic migrations, seeds, resets, or deletions).
- **Verification**: Run `node scripts/check-css-rules.mjs` and `node scripts/responsive-audit.mjs` across all pages and viewports (`320px` to `1920px+`) before finishing.
