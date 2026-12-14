import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'apps/web/src');
const ALLOW_PX_WIDTH_FILES = new Set(['HeroCanvasTemplate.tsx']);
const NAV_LOGO_HEADER_FILES = new Set(['LuxurySiteHeader.tsx', 'luxury-chrome.css']);
const violations = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(css|tsx?)$/.test(entry.name)) checkFile(full, entry.name);
  }
}

function checkFile(filePath, fileName) {
  const rel = path.relative(process.cwd(), filePath);
  const src = fs.readFileSync(filePath, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    const trimmed = line.trim();
    const isComment = trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*');

    // 1. Fail if raw 100vh appears
    if (!isComment && /\b100vh\b/.test(line)) {
      violations.push(`${rel}:${i + 1} raw 100vh found (use 100dvh or svh)`);
    }
    // 2. Fail if word-break: break-all / break-all utility appears
    if (!isComment && (/\bword-break\s*:\s*break-all\b/i.test(line) || /\bbreak-all\b/.test(line))) {
      violations.push(`${rel}:${i + 1} forbidden word-break: break-all / break-all`);
    }
    // 3. Fail if overflow-wrap: anywhere appears anywhere in styles/components
    if (!isComment && /\boverflow-wrap\s*:\s*anywhere\b/i.test(line)) {
      violations.push(`${rel}:${i + 1} forbidden overflow-wrap: anywhere`);
    }
    // 4. Fail if ellipsis / truncate appears on public nav or logo/brand elements
    if (NAV_LOGO_HEADER_FILES.has(fileName) && !isComment && (/\btext-overflow\s*:\s*ellipsis\b/i.test(line) || /\btruncate\b/.test(line))) {
      violations.push(`${rel}:${i + 1} forbidden ellipsis / truncate in shared header/nav`);
    }
    // 5. Fail if hamburger / menu toggle classes or attributes appear
    if (!isComment && /(lux-mobile-burger|lux-burger-line|icon-morph-bars|hamburger)/i.test(line)) {
      violations.push(`${rel}:${i + 1} forbidden hamburger menu toggle code`);
    }
    // 6. Flag fixed px font sizes > 24px or CSS widths > 400px
    if (fileName.endsWith('.css')) {
      const m = line.match(/font-size\s*:\s*(\d+)px/i);
      if (m && Number(m[1]) > 24) {
        violations.push(`${rel}:${i + 1} fixed px font-size (${m[1]}px) — use clamp tokens`);
      }
      const wm = line.match(/(?:^|[;\s{])width\s*:\s*(\d+)px/i);
      if (wm && Number(wm[1]) > 400 && !line.includes('max-width')) {
        violations.push(`${rel}:${i + 1} fixed CSS width (${wm[1]}px > 400px)`);
      }
    }
    if (!ALLOW_PX_WIDTH_FILES.has(fileName) && /w-\[(?:4[0-9]{2}|[5-9][0-9]{2}|[0-9]{4,})px\]/.test(line)) {
      violations.push(`${rel}:${i + 1} fixed Tailwind width >400px without min(100%, ...)`);
    }
  });
}

walk(ROOT);
if (violations.length > 0) {
  console.error('Responsive & CSS Lint Guard FAILED:\n' + violations.map((v) => ` - ${v}`).join('\n'));
  process.exit(1);
}
console.log('Responsive Lint Guard PASS: 0 break-all, 0 overflow-wrap: anywhere, 0 nav/logo ellipsis, 0 hamburger toggles, 0 raw 100vh.');
