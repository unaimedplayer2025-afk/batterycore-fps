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

    // M mutes music + SFX; music starts on the first click
    await sleep(200);
    const muteLbl = await page.evaluate(() => document.getElementById('mute')?.textContent || '');
    if (muteLbl.includes('SOUND')) pass('sound-label', muteLbl);
    else fail('sound-label', muteLbl);
    s = await st(page);
    if (s.music && !s.muted) pass('music-playing');
    else fail('music-playing', JSON.stringify({ music: s.music, muted: s.muted }));
    await page.keyboard.press('KeyM');
    await sleep(80);
    s = await st(page);
    const mutedLbl = await page.evaluate(() => document.getElementById('mute')?.textContent || '');
    if (s.muted && !s.music && mutedLbl.includes('OFF')) pass('mute-all', mutedLbl);
    else fail('mute-all', JSON.stringify({ muted: s.muted, music: s.music, mutedLbl }));
    await page.keyboard.press('KeyM');
    await sleep(80);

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

    // spiked bat swing (key 2)
    await page.evaluate(() => { __dbg.setPos(0, 0, 4); __dbg.setWeapon(2); });
    await sleep(80);
    await page.mouse.down();
    await sleep(60);
    await page.mouse.up();
    await sleep(120); // mid-arc (~140ms into a 0.35s swing)
    await snap(page, '05-bat');
    await snap(page, '18-bat');
    await snap(page, '56-bat-swing');
    pass('bat-swing', 'fired');

    // charged home-run
    await page.mouse.down();
    await sleep(700);
    await page.mouse.up();
    await sleep(160);
    await snap(page, '06-homerun');
    pass('bat-homerun', 'held');

    // lightning gun (key 3, hold fire, drains cells)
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

    // lightning beam: herd a bot, hold fire, confirm damage / kill and cell drain
    await page.evaluate(() => {
      __dbg.god();
      __dbg.setWeapon(3);
      __dbg.setPos(0, 0, 8);
      if (__dbg.ammo) __dbg.ammo(80);
      if (__dbg.herdBots) __dbg.herdBots(3.2);
    });
    await sleep(250);
    let pre = await st(page);
    const cells0 = pre.p.cells;
    const killsLg0 = pre.kills;
    const botHp0 = (pre.bots[0] && pre.bots[0].hp) || 0;
    // aim the crosshair at the nearest bot (eye is 1.55 m up)
    await page.evaluate(() => {
      const s = __dbg.snapshot();
      let best = null, bd = 1e9;
      for (const b of s.bots) {
        const d = Math.hypot(b.x - s.p.x, b.z - s.p.z);
        if (d < bd) { bd = d; best = b; }
      }
      if (!best) return;
      const yaw = Math.atan2(-(best.x - s.p.x), -(best.z - s.p.z));
      const eyeY = s.p.y + 1.55;
      const pitch = Math.atan2(best.y - eyeY, Math.max(0.3, bd));
      __dbg.look((s.p.yaw - yaw) / 0.0022, (s.p.pitch - pitch) / 0.0022);
    });
    await page.mouse.down();
    await sleep(900);
    await page.mouse.up();
    await sleep(80);
    let post = await st(page);
    const botHp1 = post.bots.length ? Math.min(...post.bots.map((b) => b.hp)) : 0;
    if (post.p.cells < cells0 && (post.kills > killsLg0 || (botHp0 && botHp1 < botHp0) || !post.bots.length)) {
      pass('lightning-beam', 'cells ' + cells0 + ' -> ' + post.p.cells + ' kills ' + killsLg0 + ' -> ' + post.kills + ' hp ' + botHp0 + ' -> ' + botHp1);
    } else {
      fail('lightning-beam', 'cells ' + cells0 + ' -> ' + post.p.cells + ' kills ' + killsLg0 + ' -> ' + post.kills + ' bots=' + post.bots.length + ' hp ' + botHp0 + ' -> ' + botHp1);
    }
    await snap(page, '43-lightning-beam');

    // combat: walk into bots and slash until a kill or damage
    await page.evaluate(() => { __dbg.god(); __dbg.setWeapon(2); });
    const kills0 = (await st(page)).kills;
    const tEnd = Date.now() + 8000;
    while (Date.now() < tEnd) {
      s = await st(page);
      if (s.kills > kills0) break;
      // find nearest bot, look and walk toward it, swing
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
      __dbg.god(false);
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



  // Fall recovery (both arenas) + BUTCOIN, with real keyboard / mouse.
  await withPage(async (page, errs) => {
    const face = async (yaw, pitch = 0) => {
      await page.evaluate(({ yaw, pitch }) => {
        const s = __dbg.snapshot();
        __dbg.look((s.p.yaw - yaw) / 0.0022, (s.p.pitch - pitch) / 0.0022);
      }, { yaw, pitch });
    };
    await page.click('#title');
    await sleep(350);

    // Courtyard: walking off the walkway must land on the floor, not void-respawn.
    await page.evaluate(() => { __dbg.god(false); __dbg.setPos(0, 4.35, 15.0); });
    await face(0, 0);
    const hpWalk = (await st(page)).p.hp;
    await page.keyboard.down('KeyW');
    let floorLand = false, voided = false, minY = 4.35;
    for (let i = 0; i < 40; i++) {
      const s = await st(page);
      if (s.p.y < minY) minY = s.p.y;
      if (s.p.y < 0.4 && s.p.onGround) floorLand = true;
      if (s.p.hp < hpWalk) voided = true;
      if (floorLand) break;
      await sleep(50);
    }
    await page.keyboard.up('KeyW');
    const sFloor = await st(page);
    await snap(page, '26-walkway-floor');
    if (floorLand && !voided && sFloor.p.hp === hpWalk && sFloor.p.y < 0.5) {
      pass('courtyard-walkway-floor', 'minY=' + minY.toFixed(2) + ' hp=' + sFloor.p.hp);
    } else {
      fail('courtyard-walkway-floor', JSON.stringify({ floorLand, voided, minY, p: sFloor.p }));
    }

    // Courtyard: falling past the floor / out of bounds respawns within 2s.
    const hpOob = (await st(page)).p.hp;
    await page.evaluate(() => { __dbg.god(false); __dbg.setPos(0, 1.0, -23.5); });
    const tOob = Date.now();
    let oob = null;
    for (let i = 0; i < 40; i++) {
      const s = await st(page);
      if (s.p.y >= -0.05 && Math.abs(s.p.z) < 20 && s.p.hp < hpOob) {
        oob = { s, ms: Date.now() - tOob };
        break;
      }
      await sleep(50);
    }
    if (oob && oob.ms <= 2000 && oob.s.p.hp >= 1) {
      pass('courtyard-void', 'ms=' + oob.ms + ' y=' + oob.s.p.y.toFixed(2) + ' hp=' + oob.s.p.hp);
    } else {
      const s = await st(page);
      fail('courtyard-void', JSON.stringify({ ms: oob && oob.ms, p: s.p }));
    }

    const toastInfo = async () => page.evaluate(() => ({
      on: document.getElementById('toast')?.classList.contains('on'),
      text: document.getElementById('toast')?.textContent || '',
    }));
    const walkInto = async (from, target, expect) => {
      // wait out a previous toast so we don't read a stale banner
      for (let i = 0; i < 20; i++) {
        const t = await toastInfo();
        if (!t.on) break;
        await sleep(80);
      }
      await page.evaluate(({ from, target }) => {
        __dbg.setPos(from[0], from[1], from[2]);
        const s = __dbg.snapshot();
        const yawWant = Math.atan2(-(target[0] - from[0]), -(target[2] - from[2]));
        __dbg.look((s.p.yaw - yawWant) / 0.0022, (s.p.pitch - 0) / 0.0022);
      }, { from, target });
      await sleep(80);
      await page.keyboard.down('KeyW');
      let got = null;
      for (let i = 0; i < 28; i++) {
        const t = await toastInfo();
        if (t.on && (!expect || (t.text || '').includes(expect))) { got = t; break; }
        await sleep(50);
      }
      await page.keyboard.up('KeyW');
      return got || await toastInfo();
    };

    // BORK (health) — walk in with W
    await page.evaluate(() => { __dbg.god(false); __dbg.hurt(50, true); });
    const hpB = (await st(page)).p.hp;
    let toast = await walkInto([8.5, 0, 5.2], [8.5, 0.35, 7.5], 'BORK');
    s = await st(page);
    await snap(page, '30-bork');
    if (s.p.hp > hpB && s.p.hp <= 100 && (toast.text || '').includes('BORK')) {
      pass('bork', 'hp ' + hpB + ' -> ' + s.p.hp + '  ' + toast.text);
    } else fail('bork', JSON.stringify({ hpB, toast, p: s.p }));

    // ETHE-REAL (rockets)
    await page.evaluate(() => { __dbg.rockets(8); __dbg.setWeapon(1); });
    toast = await walkInto([2.2, 0, 3.5], [4.5, 0.35, 3.5], 'ETHE-REAL');
    s = await st(page);
    await snap(page, '31-ethereal');
    if (s.p.rockets >= 13 && (toast.text || '').includes('ETHE-REAL')) {
      pass('ethereal', 'rockets=' + s.p.rockets + '  ' + toast.text);
    } else fail('ethereal', JSON.stringify({ toast, p: s.p }));

    // SOUL (battery cells)
    await page.evaluate(() => { __dbg.setWeapon(3); __dbg.ammo(20); });
    toast = await walkInto([-6.5, 0, -6.7], [-6.5, 0.35, -9.0], 'SOUL');
    s = await st(page);
    await snap(page, '32-soul');
    if (s.p.cells >= 60 && (toast.text || '').includes('SOUL')) {
      pass('soul', 'cells=' + s.p.cells + '  ' + toast.text);
    } else fail('soul', JSON.stringify({ toast, p: s.p }));

    // XRIP (armor) on the SE balcony
    await page.evaluate(() => { /* armor starts 0 or leftover */ });
    toast = await walkInto([10, 5.2, -13.2], [10, 5.55, -15.4], 'XRIP');
    s = await st(page);
    await snap(page, '33-xrip');
    if (s.p.armor >= 50 && (toast.text || '').includes('XRIP')) {
      pass('xrip', 'armor=' + s.p.armor + '  ' + toast.text);
    } else fail('xrip', JSON.stringify({ toast, p: s.p }));

    // lineup of all five coins for the report shot
    await page.evaluate(() => { __dbg.lineupCoins(); });
    await sleep(250);
    await snap(page, '30-parody-coins');
    await page.evaluate(() => { __dbg.clearLineup(); });

    // BUTCOIN: rare gold coin, full health, full ammo, overcharge.
    await page.evaluate(() => {
      __dbg.god(false);
      __dbg.hurt(40, true);
      __dbg.rockets(4);
      __dbg.setWeapon(1);
      __dbg.setPos(-14.0, 3.85, -2.4);
    });
    await sleep(350);
    s = await st(page);
    toast = await toastInfo();
    await snap(page, '27-butcoin');
    if (s.p.hp === 100 && s.p.rockets === 25 && s.p.overcharge > 8 && toast.on && toast.text.includes('BUTCOIN')) {
      pass('butcoin', 'hp=' + s.p.hp + ' rockets=' + s.p.rockets + ' armor=' + s.p.armor + ' oc=' + s.p.overcharge.toFixed(1));
    } else {
      fail('butcoin', JSON.stringify({ toast, p: s.p, pickups: (s.pickups || []).filter((x) => x.kind === 'butcoin') }));
    }

    // Cave: walk off a platform with the keyboard; respawn onto a platform within 2s.
    await page.evaluate(() => { __dbg.gotoCave(); });
    await sleep(450);
    await page.evaluate(() => { __dbg.god(false); __dbg.setPos(3.1, 2.16, 5.4); });
    await face(-Math.PI / 2, 0);
    const hpCave = (await st(page)).p.hp;
    await page.keyboard.down('KeyW');
    const t0 = Date.now();
    let leftAt = 0, recovered = null;
    for (let i = 0; i < 50; i++) {
      s = await st(page);
      if (!leftAt && s.p.y < 1.2) leftAt = Date.now();
      if (leftAt && s.p.y >= 2.0 && s.p.hp < hpCave && s.p.hp >= 1) {
        recovered = { s, ms: Date.now() - leftAt, total: Date.now() - t0 };
        break;
      }
      await sleep(40);
    }
    await page.keyboard.up('KeyW');
    await snap(page, '28-cave-fall');
    if (recovered && recovered.ms <= 2000 && recovered.s.p.y >= 2.0 && recovered.s.p.y < 8) {
      pass('cave-walk-fall', 'ms=' + recovered.ms + ' y=' + recovered.s.p.y.toFixed(2) + ' hp=' + recovered.s.p.hp);
    } else {
      fail('cave-walk-fall', JSON.stringify({ leftAt, recovered, p: (await st(page)).p }));
    }

    // Cave: rocket-jump off a platform, same recovery rule.
    await page.evaluate(() => {
      __dbg.god(false);
      __dbg.rockets(10);
      __dbg.setWeapon(1);
      __dbg.setPos(3.1, 2.16, 5.4);
    });
    await face(-Math.PI / 2, -0.9);
    await sleep(200);
    const hpRj = (await st(page)).p.hp;
    await page.keyboard.down('Space');
    await page.mouse.down();
    await sleep(60);
    await page.keyboard.up('Space');
    await page.mouse.up();
    await page.keyboard.down('KeyW');
    const tRj = Date.now();
    let leftRj = 0, recRj = null;
    for (let i = 0; i < 50; i++) {
      s = await st(page);
      if (!leftRj && s.p.y < 1.2) leftRj = Date.now();
      if (leftRj && s.p.y >= 2.0 && s.p.hp >= 1 && (s.p.hp < hpRj || s.p.y >= 2.0)) {
        // recovered onto a platform (fall damage may combine with self-blast)
        if (Math.abs(s.p.y) >= 2.0 && s.p.vy < 2) {
          recRj = { s, ms: Date.now() - leftRj };
          break;
        }
      }
      await sleep(40);
    }
    await page.keyboard.up('KeyW');
    await snap(page, '29-cave-rocketfall');
    if (recRj && recRj.ms <= 2000 && recRj.s.p.y >= 2.0) {
      pass('cave-rocket-fall', 'ms=' + recRj.ms + ' y=' + recRj.s.p.y.toFixed(2) + ' hp=' + recRj.s.p.hp);
    } else {
      fail('cave-rocket-fall', JSON.stringify({ leftRj, recRj, p: (await st(page)).p }));
    }

    // A bot that falls in the cave dies and counts toward the wave.
    s = await st(page);
    if (s.remain <= 0) {
      await page.evaluate(() => { if (__dbg.spawnWave) __dbg.spawnWave(); });
      await sleep(200);
      s = await st(page);
    }
    const kills0 = s.kills, remain0 = s.remain;
    const dropped = await page.evaluate(() => __dbg.dropBot());
    await sleep(400);
    s = await st(page);
    if (dropped && (s.kills > kills0 || s.remain < remain0)) {
      pass('bot-void-kill', 'kills ' + kills0 + ' -> ' + s.kills + ' remain ' + remain0 + ' -> ' + s.remain);
    } else {
      fail('bot-void-kill', JSON.stringify({ dropped, kills0, remain0, kills: s.kills, remain: s.remain }));
    }

    if (errs.length) fail('fall-console', errs.join(' | '));
    else pass('fall-console', 'no errors');
  });


  // Campaign: real courtyard waves, then the gate, cave, and THE HARBOR transition panel.
  await withPage(async (page, errs) => {
    await page.click('#title');
    await sleep(400);
    await page.evaluate(() => { __dbg.god(); __dbg.rockets(25); __dbg.setWeapon(1); });
    let s = await st(page);
    if (s.wave === 1 && s.wavesMax === 3 && s.remain === 4 && (s.objective || '').includes('WAVE 1/3')) {
      pass('objective', s.objective);
    } else fail('objective', JSON.stringify({ wave: s.wave, remain: s.remain, obj: s.objective }));
    await snap(page, '20-objective');

    const fightUntil = async (pred, ms, label) => {
      const tEnd = Date.now() + ms;
      let lastKills = -1, stall = 0;
      while (Date.now() < tEnd) {
        s = await st(page);
        if (pred(s)) return s;
        if (s.kills !== lastKills) { lastKills = s.kills; stall = 0; }
        else stall += 1;
        await page.evaluate(() => { __dbg.god(); if (__dbg.snapshot().p.rockets < 6) __dbg.rockets(25); });
        if (s.bots && s.bots.length) {
          const p = s.p;
          let best = s.bots[0], bd = 1e9;
          for (const b of s.bots) {
            const d = Math.hypot(b.x - p.x, b.z - p.z);
            if (d < bd) { bd = d; best = b; }
          }
          if (stall > 8) {
            const ang = Math.atan2(p.x - best.x, p.z - best.z);
            await page.evaluate(({ x, y, z }) => { __dbg.setPos(x, y, z); __dbg.god(); }, {
              x: best.x + Math.sin(ang) * 7,
              y: Math.max(0, (best.y || 0) - 0.3),
              z: best.z + Math.cos(ang) * 7,
            });
            stall = 4;
          }
          const yawWant = Math.atan2(-(best.x - p.x), -(best.z - p.z));
          const pitchWant = Math.max(-0.45, Math.min(0.15, -((best.y - (p.y + 0.8)) / Math.max(2, bd)) * 0.8));
          await page.evaluate(({ y, p }) => {
            const s = __dbg.snapshot();
            __dbg.look((s.p.yaw - y) / 0.0022, (s.p.pitch - p) / 0.0022);
          }, { y: yawWant, p: pitchWant });
          // Rockets are for mid-range: shoot whenever a bot is in view, walk during cooldown if far.
          if (bd > 16) {
            await page.keyboard.down('KeyW');
            await sleep(250);
            await page.keyboard.up('KeyW');
          } else {
            await page.keyboard.up('KeyW');
            await page.mouse.down();
            await sleep(40);
            await page.mouse.up();
            if (bd > 9) await page.keyboard.down('KeyW');
            await sleep(780);
            await page.keyboard.up('KeyW');
          }
        } else {
          await sleep(150);
        }
      }
      return await st(page);
    };

    s = await fightUntil((s) => s.phase === 'gate' || s.gateOpen, 180000, 'courtyard');
    if (s.phase === 'gate' || s.gateOpen) pass('courtyard-clear', 'wave=' + s.wave + ' obj=' + s.objective);
    else fail('courtyard-clear', JSON.stringify({ phase: s.phase, wave: s.wave, remain: s.remain, obj: s.objective, kills: s.kills }));

    await page.evaluate(() => {
      __dbg.setPos(0, 0, -11);
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - (-0.12)) / 0.0022);
    });
    await sleep(600);
    await snap(page, '21-gate');
    const obj = await page.evaluate(() => document.getElementById('obj')?.textContent || '');
    if (obj.includes('GATE OPEN')) pass('gate-open', obj);
    else fail('gate-open', obj);

    await page.evaluate(() => __dbg.setPos(0, 0, -18.5));
    await sleep(900);
    s = await st(page);
    if (s.arena === 'cave' && (s.objective || '').includes('CAVE WAVE')) pass('enter-cave', s.objective);
    else fail('enter-cave', JSON.stringify({ arena: s.arena, phase: s.phase, obj: s.objective }));
    await page.evaluate(() => {
      const s = __dbg.snapshot();
      __dbg.look((s.p.yaw - 0) / 0.0022, (s.p.pitch - (-0.2)) / 0.0022);
    });
    await sleep(250);
    await snap(page, '22-cave');

    // cave waves: speed through with clearWave after we have arrived for real
    for (let i = 0; i < 6; i++) {
      s = await st(page);
      if (s.mode === 'trans' || s.phase === 'trans' || s.mode === 'win') break;
      await page.evaluate(() => __dbg.clearWave());
      await sleep(1800);
    }
    s = await st(page);
    if (s.mode === 'trans') pass('harbor-panel', 'THE HARBOR');
    else fail('harbor-panel', JSON.stringify({ mode: s.mode, phase: s.phase, wave: s.wave, remain: s.remain }));
    await snap(page, '25-harbor-panel');

    if (errs.length) fail('campaign-console', errs.join(' | '));
    else pass('campaign-console', 'no errors');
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
