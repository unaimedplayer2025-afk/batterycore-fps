// Harbor, boss, fall, checkpoint, and victory. Real keyboard / mouse.
// Usage: node tools/finale-tests.js [baseUrl]
const { chromium } = require('playwright-core');
const FS = require('fs'), PATH = require('path');
const BASE = process.argv[2] || 'http://127.0.0.1:8844/index.html';
const W = +(process.env.W || 1280), H = +(process.env.H || 720);
const SHOT = PATH.resolve(__dirname, '../shots');
FS.mkdirSync(SHOT, { recursive: true });
let failed = 0;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const pass = (n, x) => log('PASS  ' + n + (x ? '  ' + x : ''));
const fail = (n, x) => { failed++; log('FAIL  ' + n + (x ? '  ' + x : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function withFlags(base, extra) {
  const u = new URL(base, 'http://127.0.0.1');
  u.searchParams.set('test', '1');
  if (extra) {
    for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
  }
  return u.toString();
}

async function withPage(extra, fn) {
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: [
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGE: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('CONS: ' + m.text()); });
  const url = withFlags(BASE, extra);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => window.__ready, null, { timeout: 30000 });
  await sleep(400);
  try {
    await fn(page, errs);
  } finally {
    await browser.close();
  }
  return errs;
}

const st = (page) => page.evaluate(() => window.__dbg.snapshot());
const snap = (page, n) => page.screenshot({ path: PATH.join(SHOT, n + '.png') });

async function lookAt(page, x, y, z) {
  await page.evaluate(({ x, y, z }) => {
    const s = __dbg.snapshot();
    const eyeY = (s.p.eyeY != null) ? s.p.eyeY : (s.p.y + 1.55);
    const dx = x - s.p.x, dz = z - s.p.z, dy = y - eyeY;
    const dist = Math.hypot(dx, dz) || 0.01;
    const yawWant = Math.atan2(-dx, -dz);
    const pitchWant = Math.max(-1.2, Math.min(1.2, Math.atan2(dy, dist)));
    __dbg.look((s.p.yaw - yawWant) / 0.0022, (s.p.pitch - pitchWant) / 0.0022);
  }, { x, y, z });
}

async function start(page) {
  await page.click('#title');
  await sleep(400);
}

(async () => {
  // 1. Harbor layout, waves, fall respawn, coins
  await withPage({ lvl: 'harbor' }, async (page, errs) => {
    await start(page);
    let s = await st(page);
    if (s.mode === 'play' && s.arena === 'harbor' && (s.phase === 'harbor' || s.phase === 'fight')) {
      pass('harbor-start', 'wave=' + s.wave + ' bots=' + (s.bots || []).length + ' obj=' + s.objective);
    } else {
      fail('harbor-start', JSON.stringify({ mode: s.mode, arena: s.arena, phase: s.phase, obj: s.objective }));
    }
    // look toward the quay / ships
    await page.evaluate(() => {
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - (-0.12)) / 0.0022);
      __dbg.setPos(0, 0, 12);
    });
    await sleep(300);
    await snap(page, '48-harbor');

    const coins = (s.pickups || []).map((p) => p.kind);
    const kinds = new Set(coins);
    if (kinds.has('bork') && kinds.has('ethereal') && kinds.has('soul')) pass('harbor-coins', coins.join(','));
    else fail('harbor-coins', JSON.stringify(coins));

    // Fall off the south dock into the water
    const hp0 = s.p.hp;
    await page.evaluate(() => { __dbg.setPos(0, 1.2, 23.5); });
    await sleep(700);
    s = await st(page);
    const fell = !s.p.dead && s.p.hp < hp0 && s.p.hp >= 1 && s.p.y > -1 && s.arena === 'harbor';
    if (fell) pass('harbor-fall', 'hp ' + hp0 + ' -> ' + s.p.hp + ' y=' + s.p.y.toFixed(2));
    else fail('harbor-fall', JSON.stringify({ hp0, hp: s.p.hp, y: s.p.y, dead: s.p.dead, arena: s.arena }));

    if (errs.length) fail('harbor-console', errs.join(' | '));
    else pass('harbor-console', 'no errors');
  });

  // 2. Checkpoint: die in the harbor, restart stays in the harbor
  await withPage({ lvl: 'harbor' }, async (page, errs) => {
    await start(page);
    await sleep(200);
    await page.evaluate(() => { __dbg.kill(); });
    await sleep(250);
    let s = await st(page);
    if (s.mode === 'dead') pass('harbor-death', (s.p && s.p.hp) + ' ' + s.objective);
    else fail('harbor-death', JSON.stringify({ mode: s.mode, arena: s.arena }));
    await page.click('#dead');
    await sleep(400);
    s = await st(page);
    if (s.mode === 'play' && s.arena === 'harbor' && s.checkpoint === 'harbor') {
      pass('harbor-checkpoint', 'phase=' + s.phase + ' wave=' + s.wave);
    } else {
      fail('harbor-checkpoint', JSON.stringify({ mode: s.mode, arena: s.arena, phase: s.phase, checkpoint: s.checkpoint }));
    }
    if (errs.length) fail('ckpt-console', errs.join(' | '));
    else pass('ckpt-console', 'no errors');
  });

  // 3. Boss merge, real-input kill, victory, boss checkpoint
  await withPage({ lvl: 'boss' }, async (page, errs) => {
    await start(page);
    let s = await st(page);
    // Wait for merge, screenshot mid-merge if we can catch it
    const tMerge = Date.now() + 8000;
    let sawMerge = s.phase === 'merge' || (s.boss && s.boss.merging);
    let sawFight = false;
    while (Date.now() < tMerge) {
      s = await st(page);
      if (s.phase === 'merge' || (s.boss && s.boss.merging)) {
        if (!sawMerge) {
          sawMerge = true;
        }
        // try to look at the quay center
        await page.evaluate(() => {
          const s = __dbg.snapshot();
          __dbg.setPos(0, 0, 9);
          __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - (-0.2)) / 0.0022);
          __dbg.god();
        });
        await sleep(80);
        if (sawMerge && !page._mergeShot) {
          await snap(page, '49-merge');
          page._mergeShot = true;
        }
      }
      if (s.phase === 'boss' && s.boss && s.boss.state === 'fight') { sawFight = true; break; }
      await sleep(120);
    }
    if (sawMerge) pass('merge', 'phase reached merge');
    else fail('merge', JSON.stringify({ phase: s.phase, boss: s.boss }));
    if (!page._mergeShot) await snap(page, '49-merge');

    s = await st(page);
    if (!(s.phase === 'boss' && s.boss && s.boss.state === 'fight')) {
      // give it a little more time
      const t2 = Date.now() + 5000;
      while (Date.now() < t2) {
        s = await st(page);
        if (s.phase === 'boss' && s.boss && s.boss.state === 'fight') break;
        await sleep(150);
      }
    }
    if (s.phase === 'boss' && s.boss && s.boss.state === 'fight') {
      pass('boss-start', 'hp=' + s.boss.hp + ' cores=' + (s.boss.cores || []).length);
    } else {
      fail('boss-start', JSON.stringify({ phase: s.phase, boss: s.boss }));
      if (errs.length) fail('boss-console', errs.join(' | '));
      return;
    }

    await page.evaluate(() => {
      __dbg.god();
      __dbg.setWeapon(3);
      if (__dbg.ammo) __dbg.ammo(200);
      const p = __dbg.snapshot().p;
      // stay on the south side of the quay so cores are in view
      __dbg.setPos(0, 0, 8.5);
    });
    await sleep(150);
    await snap(page, '50-boss');

    // Real mouse hold + look: burn down each living core, then the head.
    const tEnd = Date.now() + 120000;
    let lastTarget = null;
    await page.keyboard.press('Digit3');
    while (Date.now() < tEnd) {
      s = await st(page);
      if (s.mode === 'win' || s.phase === 'win' || (s.boss && s.boss.state === 'dead')) break;
      if (s.boss && s.boss.state === 'collapse') {
        await sleep(200);
        continue;
      }
      await page.evaluate(() => {
        __dbg.god();
        if (__dbg.snapshot().p.cells < 20) __dbg.ammo(200);
        __dbg.setWeapon(3);
      });
      const targets = [];
      if (s.boss && s.boss.cores) {
        for (const c of s.boss.cores) if (c && c.alive) targets.push(c);
      }
      if (s.boss && s.boss.head && s.boss.head.exposed && s.boss.head.alive) targets.push(s.boss.head);
      if (targets.length) {
        // closest core
        const p = s.p;
        targets.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        const c = targets[0];
        // stand a comfortable distance south if we get too close
        const d = Math.hypot(c.x - p.x, c.z - p.z);
        if (d < 3.5 || d > 14) {
          await page.evaluate(({ x, z }) => { __dbg.setPos(x, 0, z); __dbg.god(); }, {
            x: c.x * 0.15,
            z: Math.max(6.5, Math.min(9.5, c.z + 7)),
          });
        }
        await lookAt(page, c.x, c.y, c.z);
        await page.mouse.down();
        await sleep(200);
        await lookAt(page, c.x, c.y, c.z);
        await sleep(400);
        await page.mouse.up();
        lastTarget = c.id + ' hp=' + c.hp;
      } else {
        await sleep(150);
      }
    }
    await page.mouse.up().catch(() => {});
    s = await st(page);
    // wait for victory panel after collapse
    const tWin = Date.now() + 6000;
    while (Date.now() < tWin && s.mode !== 'win') {
      await sleep(200);
      s = await st(page);
    }
    if (s.mode === 'win') pass('boss-kill', 'victory  last=' + lastTarget);
    else fail('boss-kill', JSON.stringify({ mode: s.mode, phase: s.phase, boss: s.boss, lastTarget }));
    await snap(page, '51-victory');

    const winTxt = await page.evaluate(() => document.getElementById('win')?.innerText || '');
    if (s.mode === 'win' && /SWARM IS BROKEN/i.test(winTxt) && /John Scotto/i.test(winTxt) && /sub7/i.test(winTxt)) {
      pass('victory-copy', 'credits present');
    } else fail('victory-copy', 'mode=' + s.mode + ' ' + winTxt.slice(0, 240));

    if (errs.length) fail('boss-console', errs.join(' | '));
    else pass('boss-console', 'no errors');
  });

  // 4. Boss death restarts at the boss, not the courtyard
  await withPage({ lvl: 'boss' }, async (page, errs) => {
    await start(page);
    const t2 = Date.now() + 9000;
    let s;
    while (Date.now() < t2) {
      s = await st(page);
      if (s.phase === 'boss' && s.boss && s.boss.state === 'fight') break;
      await sleep(150);
    }
    await page.evaluate(() => { __dbg.god(false); __dbg.kill(); });
    await sleep(300);
    s = await st(page);
    if (s.mode !== 'dead') fail('boss-death', JSON.stringify({ mode: s.mode, phase: s.phase }));
    else pass('boss-death', 'checkpoint=' + s.checkpoint);
    await page.click('#dead');
    await sleep(500);
    s = await st(page);
    if (s.mode === 'play' && s.arena === 'harbor' && (s.checkpoint === 'boss' || s.phase === 'merge' || s.phase === 'boss')) {
      pass('boss-checkpoint', 'phase=' + s.phase + ' arena=' + s.arena);
    } else {
      fail('boss-checkpoint', JSON.stringify({ mode: s.mode, arena: s.arena, phase: s.phase, checkpoint: s.checkpoint }));
    }
    if (errs.length) fail('boss-ckpt-console', errs.join(' | '));
    else pass('boss-ckpt-console', 'no errors');
  });

  log('--------');
  if (failed) {
    log(failed + ' FAILED');
    process.exit(1);
  } else {
    log('ALL FINALE TESTS PASSED');
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
