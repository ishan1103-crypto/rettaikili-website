/* Layout regression check.
   Run after any layout change:  node .tmp/layoutcheck.js
   It walks every page at phone, tablet and desktop widths and reports
   anything that would look broken to a visitor. */
const { chromium } = require('playwright-core');

const SITE = process.env.SITE || 'https://rettaikili.vercel.app';
const SIZES = [
  { name: 'phone',   width: 390,  height: 844,  mobile: true  },
  { name: 'tablet',  width: 820,  height: 1180, mobile: true  },
  { name: 'desktop', width: 1440, height: 900,  mobile: false },
];
const ROUTES = ['/', '/shop', '/about', '/recipes', '/gallery', '/contact',
                '/export', '/track', '/saved', '/product/0', '/recipe/0'];

async function dismissModals(p) {
  await p.evaluate(() => {
    const hit = re => [...document.querySelectorAll('button')].find(b => re.test(b.textContent));
    const a = hit(/Keep English/i); if (a) a.click();
    const b = hit(/Only what is needed|^Accept$/i); if (b) b.click();
  }).catch(() => {});
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  let problems = 0;

  for (const size of SIZES) {
    const ctx = await browser.newContext({
      viewport: { width: size.width, height: size.height },
      isMobile: size.mobile, hasTouch: size.mobile,
    });
    const p = await ctx.newPage();
    console.log('\n=== ' + size.name + ' (' + size.width + 'x' + size.height + ') ===');

    for (const route of ROUTES) {
      await p.goto(SITE.replace(/\/$/, '') + '#' + route, { waitUntil: 'networkidle', timeout: 90000 });
      await p.waitForTimeout(1200);
      await dismissModals(p);
      await p.waitForTimeout(500);

      // let lazy sections render
      await p.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 600) {
          scrollTo(0, y); await new Promise(r => setTimeout(r, 25));
        }
        scrollTo(0, 0);
      });
      await p.waitForTimeout(400);

      const issues = await p.evaluate(() => {
        const out = [];
        const vw = innerWidth;

        // 1. anything spilling past the right edge causes a sideways scroll
        if (document.documentElement.scrollWidth > vw + 2)
          out.push('page scrolls sideways (' + document.documentElement.scrollWidth + ' > ' + vw + ')');

        // 2. individual elements wider than the screen
        const wide = [];
        if (document.documentElement.scrollWidth > vw + 2) {
          document.querySelectorAll('section, div, article, figure, table, pre').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.right <= vw + 4) return;
            const cs = getComputedStyle(el);
            if (cs.overflowX !== 'visible') return;
            /* a 3D transform reports a huge rect without actually overflowing */
            if (cs.transform && cs.transform !== 'none') return;
            if (el.closest('[style*="perspective"], .mq3d, .marq')) return;
            wide.push((el.className || el.tagName).toString().split(' ')[0]);
          });
        }
        if (wide.length) out.push('wider than screen: ' + [...new Set(wide)].slice(0, 4).join(', '));

        // 3. text too small to read on a phone
        const tiny = [];
        document.querySelectorAll('p, li, a, span, small').forEach(el => {
          if (!el.textContent.trim()) return;
          const r = el.getBoundingClientRect();
          if (r.width === 0) return;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs && fs < 10) tiny.push(fs.toFixed(0) + 'px');
        });
        if (tiny.length > 3) out.push(tiny.length + ' elements under 10px text');

        // 4. tap targets too small to hit on touch
        if (matchMedia('(pointer: coarse)').matches) {
          let small = 0;
          document.querySelectorAll('a, button').forEach(el => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.top > innerHeight || r.bottom < 0) return;
            if (r.height < 28 || r.width < 28) small++;
          });
          if (small > 6) out.push(small + ' tap targets under 28px');
        }

        // 5. carousels and scrollers must still be scrollable
        document.querySelectorAll('[class*="carousel"], [class*="marquee"], [class*="scroller"], .mq3d, .gal, .rgrid, .grid')
          .forEach(el => {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') return;  // hidden on purpose
            if (!el.children.length) return;                                   // nothing to show yet
            // a section belonging to another route is hidden by its .page
            // ancestor, not by its own style, so walk up before judging it
            if (el.closest('.page') && getComputedStyle(el.closest('.page')).display === 'none') return;
            if (el.offsetParent === null) return;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0)
              out.push('collapsed: ' + String(el.className).split(' ')[0]);
          });

        // 6. images that failed to load
        let broken = 0;
        document.querySelectorAll('img').forEach(i => {
          // an empty src is a placeholder filled in at runtime (the pack shot,
          // the certificate, the order QR), not an image that failed to load
          if (!i.getAttribute('src')) return;
          if (i.complete && i.naturalWidth === 0) broken++;
        });
        if (broken) out.push(broken + ' broken images');

        // 7. the floating card must not cover content
        const s = document.getElementById('sugg');
        if (s && s.classList.contains('on') && !s.classList.contains('ducked')) {
          const R = s.getBoundingClientRect();
          let over = 0;
          document.querySelectorAll('a.btn, button.btn, article.card, .mini, .rcard, .mq3d__card').forEach(t => {
            if (s.contains(t)) return;
            const q = t.getBoundingClientRect();
            if (q.width === 0 || q.bottom < 0 || q.top > innerHeight) return;
            if (!(q.right <= R.left || q.left >= R.right || q.bottom <= R.top || q.top >= R.bottom)) over++;
          });
          if (over) out.push('suggestion card covers ' + over + ' element(s)');
        }

        return out;
      });

      if (issues.length) {
        problems += issues.length;
        console.log('  ' + route.padEnd(12) + ' ' + issues.join(' | '));
      } else {
        console.log('  ' + route.padEnd(12) + ' ok');
      }
    }
    await ctx.close();
  }

  console.log('\n' + (problems ? 'TOTAL ISSUES: ' + problems : 'No layout issues found'));
  await browser.close();
})();
