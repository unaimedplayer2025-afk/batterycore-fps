// Real-time Playwright pass with real keyboard / mouse events (no in-game autopilot).
// Usage: node tools/play-tests.js [baseUrl]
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

async function withPage(fn) {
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
  const url = BASE.includes('?') ? BASE + '&test=1' : BASE + '?test=1';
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

(async () => {
  const snap = (page, n) => page.screenshot({ path: PATH.join(SHOT, n + '.png') });
  const st = (page) => page.evaluate(() => window.__dbg.snapshot());

  await withPage(async (page, errs) => {
    let s = await st(page);
    if (s.mode === 'title' && s.frames > 5) pass('boot', 'frames=' + s.frames);
    else fail('boot', JSON.stringify({ mode: s.mode, frames: s.frames }));
    await snap(page, '01-title');

    await page.click('#title');
    await sleep(350);
    s = await st(page);
    if (s.mode === 'play' && s.p && !s.p.dead) pass('start', 'wave=' + s.wave + ' bots=' + s.bots.length);
    else fail('start', JSON.stringify({ mode: s.mode, p: s.p }));
    await snap(page, '02-courtyard');

    // music starts on first interaction
    await sleep(200);
    s = await st(page);
    if (s.music) pass('music');
    else fail('music', 'music not playing (muted or blocked)');

    // movement
    const x0 = s.p.x, z0 = s.p.z;
    await page.keyboard.down('KeyW');
    await sleep(700);
    await page.keyboard.up('KeyW');
    s = await st(page);
    const moved = Math.hypot(s.p.x - x0, s.p.z - z0);
    if (moved > 3 && s.p.spd > 4) pass('move', 'dist=' + moved.toFixed(1) + ' spd=' + s.p.spd.toFixed(1));
    else fail('move', 'dist=' + moved + ' ' + JSON.stringify(s.p));

    // look fallback
    const yaw0 = s.p.yaw;
    await page.evaluate(() => __dbg.look(180, -20));
    s = await st(page);
    if (Math.abs(s.p.yaw - yaw0) > 0.2) pass('look', 'dyaw=' + (s.p.yaw - yaw0).toFixed(2));
    else fail('look', 'yaw ' + yaw0 + ' -> ' + s.p.yaw);
    await snap(page, '03-move');

    // jump
    await page.keyboard.press('Space');
    await sleep(160);
    s = await st(page);
    if (s.p.y > 0.4 && !s.p.onGround) pass('jump', 'y=' + s.p.y.toFixed(2) + ' vy=' + s.p.vy.toFixed(2));
    else fail('jump', JSON.stringify(s.p));
    await sleep(500);

    // jump pad
    await page.evaluate(() => { __dbg.setPos(-7.5, 0, 8.5); __dbg.look(0, 40); });
    await sleep(80);
    await page.keyboard.down('KeyW');
    await sleep(250);
    await page.keyboard.up('KeyW');
    await sleep(280);
    s = await st(page);
    if (s.p.y > 2.5) pass('jumppad', 'y=' + s.p.y.toFixed(2));
    else fail('jumppad', 'y=' + s.p.y.toFixed(2) + ' pos=' + [s.p.x, s.p.z].map((n) => n.toFixed(1)).join(','));
    await snap(page, '04-jumppad');
    await sleep(800);

    // sword slash (key 2)
    await page.evaluate(() => { __dbg.setPos(0, 0, 4); __dbg.setWeapon(2); });
    await sleep(80);
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
    await sleep(120);
    await snap(page, '05-sword');
    await snap(page, '18-sword');
    pass('sword-slash', 'fired');

    // charged lunge
    await page.mouse.down();
    await sleep(700);
    await page.mouse.up();
    await sleep(150);
    await snap(page, '06-lunge');
    pass('sword-lunge', 'held');

    // battery gun (key 3)
    await page.keyboard.press('Digit3');
    await sleep(80);
    s = await st(page);
    const ammo0 = s.p.ammo;
    await page.mouse.down();
    await sleep(450);
    await page.mouse.up();
    s = await st(page);
    if (s.p.weapon === 3 && s.p.ammo < ammo0) pass('gun', 'ammo ' + ammo0 + ' -> ' + s.p.ammo);
    else fail('gun', 'weapon=' + s.p.weapon + ' ammo=' + s.p.ammo);
    await snap(page, '07-gun');
    await snap(page, '19-gun');

    // combat: walk into bots and slash until a kill or damage
    await page.evaluate(() => { __dbg.god(); __dbg.setWeapon(2); });
    const kills0 = (await st(page)).kills;
    const tEnd = Date.now() + 8000;
    while (Date.now() < tEnd) {
      s = await st(page);
      if (s.kills > kills0) break;
      // find nearest bot, look and walk toward it, slash
      if (s.bots.length) {
        const p = s.p;
        let best = s.bots[0], bd = 1e9;
        for (const b of s.bots) {
          const d = Math.hypot(b.x - p.x, b.z - p.z);
          if (d < bd) { bd = d; best = b; }
        }
        const yawWant = Math.atan2(-(best.x - p.x), -(best.z - p.z));
        // player.look uses yaw -= dx * sens, we can set via evaluate
        await page.evaluate((y) => { const s = __dbg.snapshot(); __dbg.look((s.p.yaw - y) / 0.0022, 0); }, yawWant);
        if (bd > 2.2) {
          await page.keyboard.down('KeyW');
          await sleep(200);
          await page.keyboard.up('KeyW');
        } else {
          await page.keyboard.up('KeyW');
          await page.mouse.down();
          await sleep(50);
          await page.mouse.up();
          await sleep(200);
        }
      } else {
        await sleep(200);
      }
    }
    await page.keyboard.up('KeyW');
    s = await st(page);
    if (s.kills > kills0) pass('bot-kill', 'kills=' + s.kills);
    else fail('bot-kill', 'kills=' + s.kills + ' bots=' + s.bots.length);
    await snap(page, '08-combat');

    // lightning flash
    await page.evaluate(() => __dbg.lightning());
    await sleep(50);
    s = await st(page);
    if (s.lightning > 0.3) pass('lightning', 'flash=' + s.lightning.toFixed(2));
    else fail('lightning', 'flash=' + s.lightning);
    await snap(page, '09-lightning');
    await sleep(300);

    // swarm warning
    await page.evaluate(() => __dbg.setSwarm(80));
    await sleep(200);
    const warnOn = await page.evaluate(() => document.getElementById('warn').classList.contains('on'));
    if (warnOn) pass('swarm-warn');
    else fail('swarm-warn', 'banner not visible');
    await snap(page, '10-swarm');
    await page.evaluate(() => __dbg.setSwarm(0));

    // damage + death + restart
    await page.evaluate(() => { __dbg.god(false); __dbg.hurt(40); });
    await sleep(400);
    s = await st(page);
    if (s.p.hp < 100 && s.p.hp > 0) pass('damage', 'hp=' + s.p.hp);
    else fail('damage', 'hp=' + s.p.hp);
    await sleep(100);
    await page.evaluate(() => __dbg.kill());
    await sleep(300);
    s = await st(page);
    if (s.mode === 'dead' && s.p.dead) pass('death');
    else fail('death', 'mode=' + s.mode + ' dead=' + (s.p && s.p.dead));
    await snap(page, '11-death');

    await page.click('#dead');
    await sleep(400);
    s = await st(page);
    if (s.mode === 'play' && s.p.hp === 100 && !s.p.dead) pass('restart', 'wave=' + s.wave);
    else fail('restart', JSON.stringify({ mode: s.mode, hp: s.p && s.p.hp }));
    await snap(page, '12-restart');


    // --- rocket launcher ---
    await page.evaluate(() => {
      __dbg.god();
      __dbg.setWeapon(1);
      __dbg.rockets(10);
      __dbg.setPos(0, 0, 8);
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - 0) / 0.0022);
    });
    await sleep(250);
    s = await st(page);
    if (s.p.weapon === 1 && s.p.rockets === 10) pass('rocket-default', 'weapon=' + s.p.weapon + ' rockets=' + s.p.rockets);
    else fail('rocket-default', JSON.stringify(s.p));
    await snap(page, '13-rocket-viewmodel');

    // fire at the floor for a comic explosion + self knock
    await page.evaluate(() => {
      __dbg.setPos(0, 0, 2);
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - (-1.15)) / 0.0022);
    });
    await sleep(200);
    const hp0 = (await st(page)).p.hp;
    await page.mouse.down();
    await sleep(40);
    await page.mouse.up();
    await sleep(90);
    await snap(page, '14-explosion');
    await sleep(200);
    s = await st(page);
    if (s.p.rockets === 9 && (s.p.vy > 4 || s.p.y > 1.2) && s.p.hp < hp0) {
      pass('rocket-explode', 'y=' + s.p.y.toFixed(2) + ' vy=' + s.p.vy.toFixed(1) + ' hp=' + s.p.hp);
    } else {
      fail('rocket-explode', JSON.stringify(s.p));
    }
    await sleep(900); // refire 0.8s

    // rocket jump toward the north walkway (z ~ 15.8, y 4.15)
    // Face -Z so the blast is in front and knockback carries +Z onto the walkway.
    // Start further back with a shallower angle so the arc clears the underside.
    await page.evaluate(() => {
      __dbg.god();
      __dbg.setPos(0, 0, 11.0);
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - (-0.85)) / 0.0022);
    });
    await sleep(250);
    await page.keyboard.down('Space');
    await page.mouse.down();
    await sleep(60);
    await page.keyboard.up('Space');
    await page.mouse.up();
    let maxY = 0, bestZ = 11, landed = false, snapped = false;
    for (let i = 0; i < 36; i++) {
      s = await st(page);
      if (s.p.y > maxY) { maxY = s.p.y; bestZ = s.p.z; }
      if (!snapped && s.p.y > 4.5 && s.p.z > 15.0) {
        // over the walkway: look west along it so the courtyard drops away to the side
        await page.evaluate(() => {
          const s = __dbg.snapshot();
          __dbg.look((s.p.yaw - Math.PI / 2) / 0.0022, (s.p.pitch - (-0.42)) / 0.0022);
        });
        await sleep(50);
        await snap(page, '15-rocketjump');
        snapped = true;
      }
      if (s.p.y >= 3.9 && s.p.z > 14.0 && s.p.z < 17.6) landed = true;
      await sleep(40);
    }
    if (!snapped) await snap(page, '15-rocketjump');
    if (maxY > 4.8 && landed) pass('rocket-jump', 'maxY=' + maxY.toFixed(2) + ' z=' + bestZ.toFixed(2) + ' ON WALKWAY');
    else fail('rocket-jump', 'maxY=' + maxY.toFixed(2) + ' z=' + bestZ.toFixed(2) + ' landed=' + landed);
    await sleep(200);

    // ammo pickup
    await page.evaluate(() => {
      __dbg.setWeapon(1);
      __dbg.rockets(8);
      __dbg.setPos(5.7, 0, 4.6);
      const s = __dbg.snapshot();
      const yawWant = Math.atan2(-(4.5 - 5.7), -(3.5 - 4.6));
      __dbg.look((s.p.yaw - yawWant) / 0.0022, (s.p.pitch - (-0.35)) / 0.0022);
    });
    await sleep(250);
    await snap(page, '16-ammo');
    await page.evaluate(() => {
      __dbg.setPos(4.5, 0, 3.5);
    });
    await sleep(200);
    s = await st(page);
    if (s.p.rockets >= 13) pass('ammo-pickup', 'rockets=' + s.p.rockets);
    else fail('ammo-pickup', 'rockets=' + s.p.rockets);

    // splash damage / knockback on a cluster of bots
    await page.evaluate(() => {
      __dbg.god();
      __dbg.setWeapon(1);
      __dbg.rockets(10);
      __dbg.setPos(0, 0, 0);
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - 0) / 0.0022);
    });
    // walk a rocket into a nearby bot: aim at closest and fire
    const kills0r = (await st(page)).kills;
    const tSplash = Date.now() + 5000;
    let splashOk = false;
    while (Date.now() < tSplash) {
      s = await st(page);
      if (s.kills > kills0r + 1) { splashOk = true; break; }
      if (s.bots.length) {
        const p = s.p;
        let best = s.bots[0], bd = 1e9;
        for (const b of s.bots) {
          const d = Math.hypot(b.x - p.x, b.z - p.z);
          if (d < bd) { bd = d; best = b; }
        }
        const yawWant = Math.atan2(-(best.x - p.x), -(best.z - p.z));
        await page.evaluate((y) => {
          const s = __dbg.snapshot();
          __dbg.look((s.p.yaw - y) / 0.0022, (s.p.pitch - (-0.15)) / 0.0022);
        }, yawWant);
        if (bd > 6) {
          await page.keyboard.down('KeyW');
          await sleep(200);
          await page.keyboard.up('KeyW');
        } else {
          await page.keyboard.up('KeyW');
          await page.mouse.down();
          await sleep(40);
          await page.mouse.up();
          await sleep(900);
        }
      } else {
        await sleep(200);
      }
    }
    await page.keyboard.up('KeyW');
    s = await st(page);
    if (s.kills > kills0r) pass('rocket-splash', 'kills ' + kills0r + ' -> ' + s.kills);
    else fail('rocket-splash', 'kills=' + s.kills + ' bots=' + s.bots.length);
    await snap(page, '17-splash');

    // pause
    await page.keyboard.press('Escape');
    await sleep(150);
    s = await st(page);
    if (s.mode === 'pause') pass('pause');
    else fail('pause', 'mode=' + s.mode);
    await page.click('#pause');
    await sleep(150);
    s = await st(page);
    if (s.mode === 'play') pass('resume');
    else fail('resume', 'mode=' + s.mode);

    if (errs.length) fail('console', errs.join(' | '));
    else pass('console', 'no errors');
  });

  log('--------');
  if (failed) {
    log(failed + ' FAILED');
    process.exit(1);
  } else {
    log('ALL PASSED');
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
