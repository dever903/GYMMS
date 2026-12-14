import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.env.AUDIT_BASE_URL || 'http://localhost:3000';
const REPORT_DIR = path.resolve(process.cwd(), 'responsive-report');
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

const PAGES = [
  { name: 'home', path: '/styleguide/home', isPublicSite: true },
  { name: 'machines', path: '/styleguide/machines', isPublicSite: true },
  { name: 'gallery', path: '/styleguide/gallery', isPublicSite: true },
  { name: 'about', path: '/styleguide/about', isPublicSite: true },
  { name: 'contact', path: '/styleguide/contact', isPublicSite: true },
  { name: 'styleguide', path: '/styleguide', isPublicSite: false },
  { name: 'login', path: '/login', isPublicSite: false },
];

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568, mobile: true, screenshot: true },
  { name: '360x740', width: 360, height: 740, mobile: true, screenshot: false },
  { name: '390x844', width: 390, height: 844, mobile: true, screenshot: true },
  { name: '430x932', width: 430, height: 932, mobile: true, screenshot: false },
  { name: '537x782', width: 537, height: 782, mobile: true, screenshot: true },
  { name: '768x1024', width: 768, height: 1024, mobile: true, screenshot: true },
  { name: '1024x768', width: 1024, height: 768, mobile: false, screenshot: false },
  { name: '1280x720', width: 1280, height: 720, mobile: false, screenshot: false },
  { name: '1440x900', width: 1440, height: 900, mobile: false, screenshot: true },
  { name: '1920x1080', width: 1920, height: 1080, mobile: false, screenshot: true },
  { name: '2560x1440', width: 2560, height: 1440, mobile: false, screenshot: false },
  { name: '3840x2160', width: 3840, height: 2160, mobile: false, screenshot: false },
];

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Edge executable not found on Windows.');
}

async function waitForPortJson(port, retries = 40) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Chrome CDP port ${port}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    this.ws.close();
  }
}

async function main() {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  const exe = findChrome();
  const userDataDir = path.join(REPORT_DIR, '.chrome-profile');
  fs.mkdirSync(userDataDir, { recursive: true });
  const port = 9341;

  const child = spawn(
    exe,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: 'ignore' }
  );

  let cdp;
  try {
    const targets = await waitForPortJson(port);
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.enable').catch(() => {});

    const results = [];

    for (const pg of PAGES) {
      for (const vp of VIEWPORTS) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: vp.width,
          height: vp.height,
          deviceScaleFactor: vp.mobile ? 2 : 1,
          mobile: Boolean(vp.mobile),
        });
        await cdp.send('Page.navigate', { url: `${BASE_URL}${pg.path}` });
        await new Promise((r) => setTimeout(r, 850));

        // Ensure scrolled to top for check 1..7, then scroll to bottom for check 8
        const evalRes = await cdp.send('Runtime.evaluate', {
          returnByValue: true,
          awaitPromise: true,
          expression: `(async () => {
            window.scrollTo({ top: 0, behavior: 'instant' });
            await new Promise(r => setTimeout(r, 80));
            const vw = window.innerWidth;
            const sw = document.documentElement.scrollWidth;
            const overflowPx = Math.max(0, sw - vw);
            const isPublic = ${pg.isPublicSite};

            // 2. Header gym name fully visible & not truncated
            let brandTruncated = false;
            const brandEl = document.querySelector('.lux-brand-name');
            if (isPublic && brandEl) {
              if (brandEl.scrollWidth > brandEl.clientWidth + 1) {
                brandTruncated = 'scroll=' + brandEl.scrollWidth + ' > client=' + brandEl.clientWidth;
              }
            }

            // 3. All 5 bottom-nav labels fully visible & single-line when bottom nav rendered
            const clippedBottomLabels = [];
            const bottomNav = document.querySelector('.lux-bottom-header');
            if (isPublic && bottomNav && getComputedStyle(bottomNav).display !== 'none') {
              const items = bottomNav.querySelectorAll('.lux-bottom-nav-label');
              for (const lbl of items) {
                const r = lbl.getBoundingClientRect();
                if (lbl.scrollWidth > lbl.clientWidth + 1 || lbl.getClientRects().length > 1 || r.width === 0) {
                  clippedBottomLabels.push(lbl.textContent + '(' + lbl.scrollWidth + '/' + Math.round(lbl.clientWidth) + ')');
                }
              }
            }

            // 4. Zero hamburger/menu-toggle elements in DOM
            const burgers = document.querySelectorAll('.lux-mobile-burger, .lux-burger-line, .icon-morph-bars, button[aria-label*="navigation menu" i]');
            const hamburgerCount = burgers.length;

            // 5. No heading breaks mid-word & no word wider than heading content box
            const midWordHeadings = [];
            for (const h of document.querySelectorAll('h1, h2, h3')) {
              const st = getComputedStyle(h);
              if (st.display === 'none' || st.visibility === 'hidden') continue;
              const hr = h.getBoundingClientRect();
              if (hr.width === 0) continue;
              const padL = parseFloat(st.paddingLeft) || 0;
              const padR = parseFloat(st.paddingRight) || 0;
              const contentW = hr.width - padL - padR;

              const walker = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
              let tn;
              while ((tn = walker.nextNode())) {
                const txt = tn.nodeValue || '';
                const re = /\\S+/g;
                let m;
                while ((m = re.exec(txt))) {
                  const range = document.createRange();
                  range.setStart(tn, m.index);
                  range.setEnd(tn, m.index + m[0].length);
                  const rects = range.getClientRects();
                  if (rects.length > 1) {
                    midWordHeadings.push(h.tagName + ' wrapped "' + m[0] + '" across ' + rects.length + ' lines');
                  } else if (rects.length === 1 && rects[0].width > contentW + 2) {
                    midWordHeadings.push(h.tagName + ' word "' + m[0] + '" (' + Math.round(rects[0].width) + ' > ' + Math.round(contentW) + ')');
                  }
                  if (midWordHeadings.length >= 3) break;
                }
                if (midWordHeadings.length >= 3) break;
              }
            }

            // 6. Left edge alignment: header content, first heading, footer content (+/- 1px)
            let alignmentDelta = 0;
            let alignmentNote = '';
            if (isPublic) {
              const headerC = document.querySelector('header .container');
              const hBrand = document.querySelector('.lux-logo-link');
              const firstH = document.querySelector('main h1, main h2');
              const footerC = document.querySelector('footer .container');
              if (headerC && hBrand && firstH && footerC) {
                const hcRect = headerC.getBoundingClientRect();
                const hcPadL = parseFloat(getComputedStyle(headerC).paddingLeft) || 0;
                const headerInnerL = hcRect.left + hcPadL;
                const hLeft = firstH.getBoundingClientRect().left;
                const fcRect = footerC.getBoundingClientRect();
                const fcPadL = parseFloat(getComputedStyle(footerC).paddingLeft) || 0;
                const footerInnerL = fcRect.left + fcPadL;
                const d1 = Math.abs(headerInnerL - hLeft);
                const d2 = Math.abs(headerInnerL - footerInnerL);
                alignmentDelta = Math.max(d1, d2);
                if (alignmentDelta > 2) {
                  alignmentNote = 'hdr=' + Math.round(headerInnerL) + ' h1=' + Math.round(hLeft) + ' ftr=' + Math.round(footerInnerL);
                }
              }
            }

            // 7. Content width >= 85% on phones (<= 639px)
            let contentWidthTooNarrow = false;
            if (vw <= 639) {
              const mainEl = document.querySelector('main');
              if (mainEl) {
                const mr = mainEl.getBoundingClientRect();
                if (mr.width < vw * 0.85) {
                  contentWidthTooNarrow = Math.round(mr.width) + ' < ' + Math.round(vw * 0.85);
                }
              }
              if (isPublic) {
                const firstH = document.querySelector('main h1, main h2');
                const parentBlock = firstH?.parentElement;
                if (parentBlock && parentBlock.getBoundingClientRect().width < vw * 0.72) {
                  contentWidthTooNarrow = 'headingBlock=' + Math.round(parentBlock.getBoundingClientRect().width) + ' < ' + Math.round(vw * 0.72);
                }
              }
            }

            // 8. Fixed header & bottom bar do not hide top/bottom text
            let obscuredText = false;
            if (isPublic) {
              const headerEl = document.querySelector('header');
              const firstHeading = document.querySelector('main section');
              if (headerEl && firstHeading) {
                const hr = headerEl.getBoundingClientRect();
                const sr = firstHeading.getBoundingClientRect();
                if (sr.top < hr.bottom - 2) {
                  obscuredText = 'top section behind header (' + Math.round(sr.top) + ' < ' + Math.round(hr.bottom) + ')';
                }
              }
              window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
              await new Promise(r => setTimeout(r, 150));
              const bNav = document.querySelector('.lux-bottom-header');
              const bNavTop = bNav && getComputedStyle(bNav).display !== 'none'
                ? bNav.getBoundingClientRect().top
                : window.innerHeight;
              const lastFooterText = document.querySelector('footer .container');
              if (lastFooterText) {
                const fr = lastFooterText.getBoundingClientRect();
                if (fr.bottom > bNavTop + 2) {
                  obscuredText = 'footer behind bottom nav (' + Math.round(fr.bottom) + ' > ' + Math.round(bNavTop) + ')';
                }
              }
            }

            return {
              overflowPx,
              brandTruncated,
              clippedBottomLabels,
              hamburgerCount,
              midWordHeadings,
              alignmentDelta: Math.round(alignmentDelta * 10) / 10,
              alignmentNote,
              contentWidthTooNarrow,
              obscuredText,
            };
          })()`,
        });

        const v = evalRes.result.value;
        const pass =
          v.overflowPx === 0 &&
          !v.brandTruncated &&
          v.clippedBottomLabels.length === 0 &&
          v.hamburgerCount === 0 &&
          v.midWordHeadings.length === 0 &&
          !v.alignmentNote &&
          !v.contentWidthTooNarrow &&
          !v.obscuredText;

        const reasons = [];
        if (v.overflowPx > 0) reasons.push(`overflow=${v.overflowPx}px`);
        if (v.brandTruncated) reasons.push(`brand=${v.brandTruncated}`);
        if (v.clippedBottomLabels.length) reasons.push(`nav=${v.clippedBottomLabels.join(',')}`);
        if (v.hamburgerCount > 0) reasons.push(`burgers=${v.hamburgerCount}`);
        if (v.midWordHeadings.length) reasons.push(`words=${v.midWordHeadings.join(';')}`);
        if (v.alignmentNote) reasons.push(`align=${v.alignmentNote}`);
        if (v.contentWidthTooNarrow) reasons.push(`width=${v.contentWidthTooNarrow}`);
        if (v.obscuredText) reasons.push(`hidden=${v.obscuredText}`);

        results.push({
          page: pg.name,
          viewport: vp.name,
          pass,
          overflowPx: v.overflowPx,
          brandOk: !v.brandTruncated,
          bottomNavOk: v.clippedBottomLabels.length === 0,
          noHamburger: v.hamburgerCount === 0,
          noMidWordBreak: v.midWordHeadings.length === 0,
          alignedLeft: !v.alignmentNote,
          fullWidthPhone: !v.contentWidthTooNarrow,
          notObscured: !v.obscuredText,
          reasons: reasons.join(' | '),
        });

        if (vp.screenshot || !pass) {
          await cdp.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' });
          await new Promise((r) => setTimeout(r, 80));
          const shot = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
          fs.writeFileSync(path.join(REPORT_DIR, `${pg.name}__${vp.name}.png`), Buffer.from(shot.data, 'base64'));
        }
      }
    }

    const failed = results.filter((r) => !r.pass);
    fs.writeFileSync(
      path.join(REPORT_DIR, 'summary.json'),
      JSON.stringify({ total: results.length, failedCount: failed.length, results }, null, 2)
    );
    console.log(`AUDIT_COMPLETE total=${results.length} passed=${results.length - failed.length} failed=${failed.length}`);
    for (const f of failed) {
      console.log(`FAIL ${f.page} @ ${f.viewport}: ${f.reasons}`);
    }
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    if (cdp) cdp.close();
    child.kill('SIGKILL');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
