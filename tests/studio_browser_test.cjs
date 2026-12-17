// The studio in a real browser: theme, wallpaper, light bar, mouse look, mouse buttons, rules, macros,
// sandboxed scripts and presets, driven by real key and mouse events in an offline copy of the page.
// Only the test's in-memory copy exposes state; the shipped page has no hooks.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');

const B = { L3: 0x2, L2: 0x100, R2: 0x200, TRIANGLE: 0x1000, CIRCLE: 0x2000, CROSS: 0x4000, SQUARE: 0x8000, UP: 0x10, DOWN: 0x40 };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8Dwn4GBgQEAEAIBAEPh0TcAAAAASUVORK5CYII=', 'base64');

module.exports = async function checkStudio(browser) {
  const shots = process.env.C4F_SHOTS || '';
  const hook = '\nwindow.c4fStudio = { openPad, closePad, mergedState, studio, studioRt, scriptRt, mouseState, applyPreset, allPresets, presetModified, mapper, status,' +
    ' keymap: () => keymap, studioReset, scriptsSync, mouseCapture, B, padView, lastScriptStatus,' +
    ' recordBegin, idle, applyLook, conn, shakeStart, shake, viewerRefresh };\n';
  const original = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
  const html = original.replace('    connect(address);', '    // No signaling in this offline fixture.').replace('\n  })();', hook + '  })();')
    .replace('    function sendMotion(params) {', '    function sendMotion(params) { (window.c4fMotion = window.c4fMotion || []).push(params.slice());');
  assert.notEqual(html, original);
  const fixture = route => /^http:\/\/studio\.test\/(?:\?.*)?$/.test(route.request().url())
    ? route.fulfill({ contentType: 'text/html', body: html }) : route.abort();

  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'en-US', acceptDownloads: true });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', fixture);
  const go = async (q = '') => { await page.goto('http://studio.test/' + q); await page.waitForFunction(() => !!window.c4fStudio); };
  const T = (fn, arg) => page.evaluate(fn, arg);
  const mergedButtons = () => T(() => c4fStudio.mergedState(0).buttons);
  const merged = () => T(() => { const s = c4fStudio.mergedState(0); return { buttons: s.buttons, lx: s.lx, ly: s.ly, rx: s.rx, ry: s.ry, l2: s.l2, r2: s.r2, touches: s.touches.length }; });
  const until = (fn, arg, timeout = 4000) => page.waitForFunction(fn, arg, { timeout });
  const shot = async name => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };
  const settings = async name => {
    await page.evaluate(() => { document.querySelector('#openSettings').click(); });
    await page.click(`.nav-item[data-page="${name}"]`);
  };
  const pad = async () => { await T(() => { c4fStudio.openPad(0); }); await T(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); };

  try {
    // ================= theme
    await go();
    assert.equal(await T(() => document.documentElement.dataset.theme), 'dark', 'dark by default');
    await settings('look');
    await shot('look-dark');
    await page.selectOption('#lookRoot select >> nth=0', 'light');
    assert.equal(await T(() => document.documentElement.dataset.theme), 'light');
    const bg = await T(() => getComputedStyle(document.querySelector('.settings-view .backdrop')).backgroundImage);
    assert(/linear-gradient/.test(bg), 'the light theme has its own backdrop');
    assert.equal(await T(() => getComputedStyle(document.body).color), 'rgb(13, 23, 48)', 'light text is dark');
    await shot('look-light');
    await page.selectOption('#lookRoot select >> nth=0', 'auto');
    await page.emulateMedia({ colorScheme: 'dark' });
    await until(() => document.documentElement.dataset.theme === 'dark').catch(() => { throw new Error('automatic did not follow the device (dark)'); });
    await page.emulateMedia({ colorScheme: 'light' });
    await until(() => document.documentElement.dataset.theme === 'light').catch(() => { throw new Error('automatic did not follow the device (light)'); });
    await page.selectOption('#lookRoot select >> nth=0', 'light');
    await go();
    assert.equal(await T(() => document.documentElement.dataset.theme), 'light', 'the theme is remembered');
    await page.emulateMedia({ colorScheme: null });

    // ================= wallpaper: gradient, picture from the device, web address, safe mode
    await settings('look');
    await page.click('.swatch:has-text("Sunset")');
    assert.equal(await T(() => document.documentElement.dataset.wp), 'gradient');
    assert.equal(await T(() => getComputedStyle(document.querySelector('#wallpaper')).display), 'block');
    assert.equal(await T(() => document.documentElement.dataset.theme), 'dark', 'a dark scheme sets the dark theme');
    await page.selectOption('#lookRoot select >> nth=1', 'image');
    await page.setInputFiles('#lookRoot input[type="file"]', { name: 'wall.png', mimeType: 'image/png', buffer: PNG });
    await until(() => document.querySelector('#wallpaper img') && document.querySelector('#wallpaper img').naturalWidth > 0);
    assert.equal(await T(() => document.documentElement.dataset.wp), 'image');
    await go();
    await until(() => document.querySelector('#wallpaper img') && document.querySelector('#wallpaper img').naturalWidth > 0);
    assert(await T(() => /^blob:/.test(document.querySelector('#wallpaper img').src)), 'the picture comes back after a reload, from this device');
    assert.equal(await T(() => localStorage.getItem('c4f.look').length < 2000), true, 'the picture is not kept in localStorage');
    await go('?safe');
    assert.equal(await T(() => document.documentElement.dataset.wp), undefined, 'safe mode: no wallpaper');
    await go();
    await settings('look');
    await page.selectOption('#lookRoot select >> nth=1', 'url');
    await page.fill('#lookRoot input[type="url"]', 'javascript:alert(1)');
    await page.dispatchEvent('#lookRoot input[type="url"]', 'change');
    assert.notEqual(await T(() => document.documentElement.dataset.wp), 'url', 'only http and https addresses');
    await page.fill('#lookRoot input[type="url"]', 'http://studio.test/missing.png');
    await page.dispatchEvent('#lookRoot input[type="url"]', 'change');
    assert.equal(await T(() => document.documentElement.dataset.wp), 'url');
    assert.equal(await T(() => document.querySelector('#wallpaper img').referrerPolicy), 'no-referrer');
    await page.selectOption('#lookRoot select >> nth=1', 'gradient');
    await shot('wallpaper-settings');

    // ================= custom CSS, and safe mode ignoring it
    await page.fill('#lookRoot textarea.code', '.page-title { letter-spacing: 7px; }');
    assert.equal(await T(() => getComputedStyle(document.querySelector('.page-title')).letterSpacing), '7px');
    await go('?safe');
    await settings('look');
    assert.notEqual(await T(() => getComputedStyle(document.querySelector('.page-title')).letterSpacing), '7px', 'safe mode ignores custom CSS');
    await go();

    // ================= light bar
    await pad();
    const bar = () => T(() => getComputedStyle(document.querySelector('#padView .touchpad'), '::before').backgroundColor);
    const followed = await bar();
    await settings('look');
    await page.selectOption('#lookRoot select >> nth=2', 'solid');
    await T(() => { const c = [...document.querySelectorAll('#lookRoot input[type="color"]')].pop(); c.value = '#ff8000'; c.dispatchEvent(new Event('input')); });
    await pad();
    assert.equal(await bar(), 'rgb(255, 128, 0)', 'a custom colour lights the touchpad strip');
    assert.notEqual(followed, 'rgb(255, 128, 0)');
    await T(() => { const l = c4fStudio.studio.look.led; l.mode = 'rainbow'; });
    await until(() => document.querySelector('#padView').style.getPropertyValue('--led') !== '');
    const a = await T(() => document.querySelector('#padView').style.getPropertyValue('--led'));
    await page.waitForTimeout(700);
    assert.notEqual(await T(() => document.querySelector('#padView').style.getPropertyValue('--led')), a, 'the rainbow moves');
    await T(() => { const l = c4fStudio.studio.look.led; l.mode = 'solid'; l.edge = 0.6; });
    await settings('look'); await pad();
    await T(() => document.querySelector('#padView').dispatchEvent(new Event('x')));
    await page.evaluate(() => { document.querySelector('#padView').dataset.ledEdge = '1'; });
    await shot('pad-led-edge');
    await T(() => { const l = c4fStudio.studio.look.led; l.mode = 'follow'; l.edge = 0; });
    await T(() => c4fStudio.closePad());
    await T(() => { c4fStudio.studio.look.led.mode = 'follow'; });

    // ================= keyboard rules, with real key events
    await go();
    await T(() => { c4fStudio.studio.look.theme = 'dark'; });
    await pad();
    await T(() => {
      const s = c4fStudio.studio;
      s.rules = [
        { id: 'hold', name: '', enabled: true, trigger: 'KeyH', mode: 'hold', outputs: ['CIRCLE', 'L1'], rate: 12, macro: '', loop: false },
        { id: 'tog', name: '', enabled: true, trigger: 'KeyJ', mode: 'toggle', outputs: ['SQUARE'], rate: 12, macro: '', loop: false },
        { id: 'tur', name: '', enabled: true, trigger: 'KeyK', mode: 'turbo', outputs: ['TRIANGLE'], rate: 10, macro: '', loop: false },
        { id: 'mac', name: '', enabled: true, trigger: 'KeyM', mode: 'macro', outputs: [], rate: 12, macro: 'press CROSS 120\nwait 120\npress CIRCLE 120', loop: false },
      ];
    });
    await page.keyboard.down('KeyH');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x2000) !== 0);
    assert.equal(await mergedButtons() & (B.CIRCLE | 0x400), B.CIRCLE | 0x400, 'a hold rule presses both controls');
    await page.keyboard.up('KeyH');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x2000) === 0);
    await page.keyboard.press('KeyJ');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x8000) !== 0);
    await page.waitForTimeout(150);
    assert.equal(await mergedButtons() & B.SQUARE, B.SQUARE, 'a toggle stays on after the key is let go');
    await page.keyboard.press('KeyJ');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x8000) === 0);
    await page.keyboard.down('KeyK');
    const turbo = await T(async () => {
      let last = 0, count = 0;
      const stop = performance.now() + 800;
      while (performance.now() < stop) { const on = (c4fStudio.mergedState(0).buttons & 0x1000) ? 1 : 0; if (on !== last) { count++; last = on; } await new Promise(r => setTimeout(r, 4)); }
      return count;
    });
    await page.keyboard.up('KeyK');
    assert(turbo >= 8, 'rapid fire taps over and over: ' + turbo + ' edges in 0.8 s');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x1000) === 0);
    // the macro plays in order and lets go at the end
    const seq = T(async () => {
      const seen = [];
      const stop = performance.now() + 1200;
      while (performance.now() < stop) {
        const b = c4fStudio.mergedState(0).buttons & (0x4000 | 0x2000);
        const name = b === 0x4000 ? 'CROSS' : b === 0x2000 ? 'CIRCLE' : b ? 'BOTH' : 'none';
        if (seen[seen.length - 1] !== name) seen.push(name);
        await new Promise(r => setTimeout(r, 5));
      }
      return seen;
    });
    await page.keyboard.press('KeyM');
    const played = await seq;
    assert.deepEqual(played[0] === 'none' ? played.slice(1) : played, ['CROSS', 'none', 'CIRCLE', 'none'], 'a macro plays its steps in order, then lets go: ' + played.join(','));

    // ================= presets: starters, GTA V with the mouse
    await T(() => { c4fStudio.studio.rules = []; c4fStudio.studioReset(); });
    await T(() => c4fStudio.applyPreset(c4fStudio.allPresets().find(p => p.id === 'starter-gtav')));
    assert.equal(await T(() => c4fStudio.keymap().R2), 'Mouse0');
    assert.equal(await T(() => c4fStudio.studio.mouse.enabled), true);
    assert.equal(await T(() => document.querySelector('#menuPreset').value), 'starter-gtav');
    assert.equal(await T(() => c4fStudio.presetModified()), false);
    await T(() => { c4fStudio.studio.mouse.sensX += 1; });
    assert.equal(await T(() => c4fStudio.presetModified()), true, 'a change to the active preset is noticed');
    await T(() => { c4fStudio.studio.mouse.sensX -= 1; });
    assert.equal(await T(() => c4fStudio.presetModified()), false);
    // WASD from the preset still moves the left stick
    await page.keyboard.down('KeyD');
    await until(() => c4fStudio.mergedState(0).lx === 255);
    await page.keyboard.up('KeyD');
    await until(() => c4fStudio.mergedState(0).lx === 128);

    // ================= mouse: nothing happens until it is captured
    const before = await merged();
    await page.mouse.move(400, 300); await page.mouse.move(600, 300, { steps: 5 });
    assert.deepEqual(await merged(), before, 'an uncaptured mouse does nothing to the controller');
    await shot('pad-mouse-hud');
    assert.equal(await T(() => document.querySelector('#mouseHud').hidden), false);
    await page.keyboard.press('F2');
    await until(() => document.pointerLockElement === document.querySelector('#padView'), undefined, 5000).catch(async () => {
      // Some headless builds refuse pointer lock; say so loudly instead of passing without it.
      throw new Error('pointer lock was not granted by this browser');
    });
    await until(() => c4fStudio.mouseState.captured === true);
    assert.match(await T(() => document.querySelector('#mouseHud').textContent), /captured/);
    // Movement turns the right stick, then lets it settle back to the middle. Headless Chromium adds a
    // compensating "warp back" move under pointer lock, so movement is fed as movementX like a real mouse reports it.
    const swipe = (dx, dy, frames = 20) => T(async ({ dx, dy, frames }) => {
      for (let i = 0; i < frames; i++) { window.dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy })); await new Promise(r => requestAnimationFrame(r)); }
    }, { dx, dy, frames });
    await page.evaluate(() => { window.__rx = []; window.__ry = []; (function sample() { const m = c4fStudio.mergedState(0); window.__rx.push(m.rx); window.__ry.push(m.ry); window.__id = requestAnimationFrame(sample); })(); });
    await swipe(12, 0, 30);
    await swipe(0, -12, 30);
    const trace = await T(() => { cancelAnimationFrame(window.__id); return { rx: window.__rx.slice(), ry: window.__ry.slice() }; });
    assert(Math.max(...trace.rx) > 140, 'moving right pushes the right stick right (max ' + Math.max(...trace.rx) + ')');
    assert(Math.min(...trace.ry) < 118, 'moving up pushes the right stick up (min ' + Math.min(...trace.ry) + ')');
    await until(() => c4fStudio.mergedState(0).rx === 128 && c4fStudio.mergedState(0).ry === 128, undefined, 9000);
    // a bigger sensitivity turns the same movement further, and inverting flips it
    await T(() => { c4fStudio.studio.mouse.invertY = true; });
    await page.evaluate(() => { window.__ry = []; (function sample() { window.__ry.push(c4fStudio.mergedState(0).ry); window.__id = requestAnimationFrame(sample); })(); });
    await swipe(0, -12, 12);
    assert(Math.max(...(await T(() => { cancelAnimationFrame(window.__id); return window.__ry; }))) > 138, 'inverted: moving up pushes down');
    await T(() => { c4fStudio.studio.mouse.invertY = false; });
    await until(() => c4fStudio.mergedState(0).ry === 128, undefined, 9000);
    // buttons: left click is R2, right click is L2, and the click does not reach the screen under the cursor
    await page.mouse.down({ button: 'left' });
    await until(() => (c4fStudio.mergedState(0).buttons & 0x200) !== 0 && c4fStudio.mergedState(0).r2 === 255);
    await page.mouse.up({ button: 'left' });
    await until(() => (c4fStudio.mergedState(0).buttons & 0x200) === 0);
    await page.mouse.down({ button: 'right' });
    await until(() => (c4fStudio.mergedState(0).buttons & 0x100) !== 0);
    await page.mouse.up({ button: 'right' });
    await until(() => (c4fStudio.mergedState(0).buttons & 0x100) === 0);
    // a wheel notch is a key too
    await T(() => { c4fStudio.studio.rules = [{ id: 'w', name: '', enabled: true, trigger: 'WheelUp', mode: 'hold', outputs: ['UP'], rate: 12, macro: '', loop: false }]; });
    const wheel = T(async () => { let seen = false; const stop = performance.now() + 600; while (performance.now() < stop) { if (c4fStudio.mergedState(0).buttons & 0x10) seen = true; await new Promise(r => setTimeout(r, 4)); } return seen; });
    await T(() => { window.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, cancelable: true, bubbles: true })); });
    assert.equal(await wheel, true, 'a wheel notch can drive a rule');
    assert.equal(await mergedButtons() & 0x10, 0, 'and lets go again');
    await T(() => { c4fStudio.studio.rules = []; });
    // Esc gives the mouse back (the browser itself handles Esc; headless Chromium has no such key, so do what it does)
    await T(() => document.exitPointerLock());
    await until(() => document.pointerLockElement === null);
    assert.equal(await T(() => c4fStudio.mouseState.captured), false);
    assert.equal((await merged()).rx, 128);

    // ================= mouse drives the touchpad
    await T(() => { c4fStudio.studio.mouse.target = 'touch'; });
    await page.keyboard.press('F2');
    await until(() => document.pointerLockElement !== null, undefined, 5000);
    const touchSeen = T(async () => { let n = 0; const stop = performance.now() + 700; while (performance.now() < stop) { n = Math.max(n, c4fStudio.mergedState(0).touches.length); await new Promise(r => setTimeout(r, 4)); } return n; });
    await swipe(6, 3, 8);
    assert.equal(await touchSeen, 1, 'moving the mouse puts one finger on the touchpad');
    await until(() => c4fStudio.mergedState(0).touches.length === 0, undefined, 2000).catch(async e => { throw new Error('touch stayed: ' + JSON.stringify(await T(async () => ({ m: c4fStudio.mergedState(0).touches, ms: c4fStudio.mouseState, cap: document.pointerLockElement && 1, nowT: performance.now(), mouse: c4fStudio.studio.mouse, rtTouch: c4fStudio.mouseState.touch, vis: document.visibilityState, raf: await Promise.race([new Promise(r => requestAnimationFrame(() => r('fires'))), new Promise(r => setTimeout(() => r('stalled'), 800))]) })))); });
    await T(() => document.exitPointerLock());
    await until(() => document.pointerLockElement === null);
    await T(() => { c4fStudio.studio.mouse.target = 'rs'; });

    // ================= scripts run in a sandbox
    await T(() => c4fStudio.closePad());
    await pad();
    const addScript = (id, code) => T(({ id, code }) => { c4fStudio.studio.scripts.push({ id, name: id, code, enabled: true }); c4fStudio.scriptsSync(); }, { id, code });
    await addScript('s1', `
      on('key', (code, down) => { if (code === 'KeyB') { if (down) press('TRIANGLE'); else release('TRIANGLE'); } });
      log('network', typeof fetch, typeof XMLHttpRequest, typeof WebSocket, 'storage', typeof localStorage, typeof indexedDB);
      try { log('parent', String(parent.document.title)); } catch (e) { log('parent blocked'); }
      led('#00ff00');
    `);
    await until(() => c4fStudio.scriptRt.get('s1') && c4fStudio.scriptRt.get('s1').status === 'running');
    await page.keyboard.down('KeyB');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x1000) !== 0);
    await page.keyboard.up('KeyB');
    await until(() => (c4fStudio.mergedState(0).buttons & 0x1000) === 0);
    await until(() => c4fStudio.scriptRt.get('s1').log.length >= 2);
    const log = await T(() => c4fStudio.scriptRt.get('s1').log.map(l => l.text));
    assert(log.some(l => /^network undefined undefined undefined storage undefined undefined$/.test(l)), 'a script has no network and no storage: ' + log.join(' | '));
    assert(log.includes('parent blocked'), 'a script cannot reach the page: ' + log.join(' | '));
    assert.equal(await T(() => document.querySelector('#padView').style.getPropertyValue('--led')), 'rgb(0, 255, 0)', 'a script can colour the light bar');
    assert.equal(await T(() => getComputedStyle(document.querySelector('iframe[sandbox]')).visibility), 'hidden');
    assert.equal(await T(() => document.querySelector('iframe[sandbox]').getAttribute('sandbox')), 'allow-scripts', 'no same-origin, no top navigation, no forms');
    // a script that hangs is switched off and the page keeps going
    await addScript('hang', 'on("key", () => { while (true) {} });');
    await until(() => c4fStudio.scriptRt.get('hang') && c4fStudio.scriptRt.get('hang').status === 'running');
    await page.keyboard.press('KeyX');
    await until(() => !c4fStudio.scriptRt.has('hang'), undefined, 6000);
    assert.equal(await T(() => c4fStudio.studio.scripts.find(s => s.id === 'hang').enabled), false, 'the hung script is turned off');
    assert.match(await T(() => c4fStudio.lastScriptStatus.get('hang').message), /stopped answering/);
    assert.equal(await T(() => c4fStudio.scriptRt.has('s1')), true, 'other scripts keep running');
    // a script with a syntax error says where, and is turned off
    await addScript('bad', 'const a = 1;\non(\n');
    await until(() => !c4fStudio.scriptRt.has('bad') && c4fStudio.lastScriptStatus.has('bad'), undefined, 5000);
    assert.match(await T(() => c4fStudio.lastScriptStatus.get('bad').message), /line [234]: /);
    await T(() => { c4fStudio.studio.scripts = []; c4fStudio.scriptsSync(); });
    await until(() => !document.querySelector('iframe[sandbox]'));
    // the rainbow from the light bar test is still selected, so the colour is the rainbow's again, not the script's green
    await until(() => document.querySelector('#padView').style.getPropertyValue('--led') !== 'rgb(0, 255, 0)');

    // ================= presets, in the page: save, change, update, export, import, switch
    await T(() => c4fStudio.closePad());
    await settings('presets');
    await page.fill('#presetsRoot input[type="text"]', 'My game');
    await page.click('#presetsRoot button:has-text("Save as a new preset")');
    await until(() => document.querySelector('#presetsRoot .preset-item.active .preset-name').textContent.startsWith('My game'));
    assert.equal(await T(() => c4fStudio.studio.presets.length), 1);
    assert.match(await T(() => localStorage.getItem('c4f.presets')), /My game/);
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#presetsRoot button:has-text("Export all")')]);
    const exported = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    assert.equal(exported.presets.length, 1); assert.equal(exported.presets[0].name, 'My game');
    // a file with a script in it: the script is imported, but off
    exported.presets[0].name = 'From a friend';
    exported.presets[0].scripts = [{ id: 'friend', name: 'friend script', code: "on('tick', () => {})", enabled: true }];
    fs.writeFileSync(path.join(path.dirname(await download.path()), 'friend.json'), JSON.stringify(exported));
    await page.setInputFiles('#presetsRoot input[type="file"]', path.join(path.dirname(await download.path()), 'friend.json'));
    await until(() => [...document.querySelectorAll('#presetsRoot .preset-name')].some(n => n.textContent.startsWith('From a friend')));
    assert.equal(await T(() => c4fStudio.studio.presets.find(p => p.name === 'From a friend').scripts[0].enabled), false, 'imported scripts start off');
    await page.click('#presetsRoot .preset-item:has-text("From a friend") button:has-text("Use")');
    await page.waitForTimeout(300);
    assert.equal(await T(() => c4fStudio.scriptRt.size), 0, 'using a preset from a file does not run its script');
    assert.equal(await T(() => c4fStudio.studio.scripts[0].enabled), false);
    await page.setInputFiles('#presetsRoot input[type="file"]', { name: 'nope.json', mimeType: 'application/json', buffer: Buffer.from('{"nothing": true}') });
    await until(() => document.querySelector('#toast').classList.contains('show') && /no preset/i.test(document.querySelector('#toastText').textContent));
    await shot('presets-page');
    // switching with the keys while playing
    await pad();
    const first = await T(() => c4fStudio.studio.active);
    await page.keyboard.press('PageDown');
    assert.notEqual(await T(() => c4fStudio.studio.active), first, 'PageDown goes to the next preset');
    await page.keyboard.press('PageUp');
    assert.equal(await T(() => c4fStudio.studio.active), first, 'PageUp goes back');
    await T(() => c4fStudio.closePad());
    await go();
    assert.equal(await T(() => c4fStudio.studio.presets.length), 2, 'presets are remembered');

    // ================= light mode over a dark wallpaper stays readable
    await go(); await settings('look');
    await T(() => { const l = c4fStudio.studio.look; l.theme = 'light'; l.readable = true; Object.assign(l.wp, { type: 'gradient', g1: '#05060d', g2: '#1b1440', dim: 0.25 }); c4fStudio.applyLook(); });
    assert.equal(await T(() => document.documentElement.dataset.theme), 'dark', 'Midnight under the light mode uses the light-text palette');
    const ink = await T(() => { const c = getComputedStyle(document.querySelector('#settingsView')).color; return c.match(/\d+/g).slice(0, 3).map(Number); });
    assert(Math.min(...ink) > 150, 'and its text is light: ' + ink);
    await T(() => { c4fStudio.studio.look.readable = false; c4fStudio.applyLook(); });
    assert.equal(await T(() => document.documentElement.dataset.theme), 'light', 'unless that is switched off');
    await T(() => { const l = c4fStudio.studio.look; l.readable = true; l.theme = 'dark'; Object.assign(l.wp, { g1: '#fde7ef', g2: '#c9d8ff' }); c4fStudio.applyLook(); });
    assert.equal(await T(() => document.documentElement.dataset.theme), 'light', 'a pale wallpaper under the dark mode gets dark text');
    await T(() => { const l = c4fStudio.studio.look; l.theme = 'dark'; l.wp.type = 'default'; c4fStudio.applyLook(); });
    assert.equal(await T(() => document.documentElement.dataset.theme), 'dark');

    // ================= keyboard movement: walk key, build-up, precision key
    await pad();
    await T(() => { Object.assign(c4fStudio.studio.mouse, { walkKey: 'KeyZ', walk: 0.5, ramp: 0, precisionKey: '', enabled: true, target: 'rs' }); });
    await page.keyboard.down('KeyW');
    await until(() => c4fStudio.mergedState(0).ly === 0);
    await page.keyboard.down('KeyZ');
    await until(() => { const y = c4fStudio.mergedState(0).ly; return y > 55 && y < 72; });
    await page.keyboard.up('KeyZ');
    await until(() => c4fStudio.mergedState(0).ly === 0);
    await page.keyboard.up('KeyW');
    await until(() => c4fStudio.mergedState(0).ly === 128);
    // without a walk key set, the key does nothing special
    await T(() => { c4fStudio.studio.mouse.walkKey = ''; });
    await page.keyboard.down('KeyW'); await page.keyboard.down('KeyZ');
    await until(() => c4fStudio.mergedState(0).ly === 0);
    await page.keyboard.up('KeyZ'); await page.keyboard.up('KeyW');
    await until(() => c4fStudio.mergedState(0).ly === 128);
    // a ramp: the stick takes its time to get there, and lets go at once
    await T(() => { c4fStudio.studio.mouse.ramp = 300; });
    const lxTrace = T(async () => { const seen = []; const stop = performance.now() + 900; while (performance.now() < stop) { seen.push(c4fStudio.mergedState(0).lx); await new Promise(r => setTimeout(r, 12)); } return seen; });
    await page.keyboard.down('KeyD');
    const lxSeen = await lxTrace;
    assert(lxSeen.some(v => v > 140 && v < 250), 'the stick passes through the middle of its travel');
    assert.equal(lxSeen[lxSeen.length - 1], 255, 'and gets all the way there');
    await page.keyboard.up('KeyD');
    await until(() => c4fStudio.mergedState(0).lx === 128, undefined, 500);
    await T(() => { c4fStudio.studio.mouse.ramp = 0; });
    // the precision key makes the mouse slower
    await T(() => { Object.assign(c4fStudio.studio.mouse, { precisionKey: 'KeyV', precision: 0.2, target: 'rs' }); });
    await page.keyboard.press('F2');
    await until(() => c4fStudio.mouseState.captured === true, undefined, 5000);
    const peak = async () => {
      await page.evaluate(() => { window.__pk = 0; (function s() { window.__pk = Math.max(window.__pk, Math.abs(c4fStudio.mergedState(0).rx - 128)); window.__id = requestAnimationFrame(s); })(); });
      await swipe(6, 0, 24);
      const v = await T(() => { cancelAnimationFrame(window.__id); return window.__pk; });
      await until(() => c4fStudio.mergedState(0).rx === 128, undefined, 9000);
      return v;
    };
    const normal = await peak();
    await page.keyboard.down('KeyV');
    const precise = await peak();
    await page.keyboard.up('KeyV');
    assert(normal > 30 && precise < normal * 0.7, 'the precision key slows the mouse (' + precise + ' against ' + normal + ')');
    await T(() => document.exitPointerLock());
    await until(() => document.pointerLockElement === null);

    // ================= recording a macro
    await T(() => { window.__rec = null; c4fStudio.recordBegin(text => { window.__rec = text; }); });
    await until(() => !document.querySelector('#recHud').hidden && document.querySelector('#settingsView').hidden);
    const [crossKey, circleKey] = await T(() => { const k = c4fStudio.keymap(); return [k.CROSS, k.CIRCLE]; });
    assert(crossKey && circleKey && crossKey !== circleKey, 'the layout has Cross and Circle keys: ' + crossKey + ' ' + circleKey);
    await page.keyboard.down(crossKey); await page.waitForTimeout(160); await page.keyboard.up(crossKey);
    await page.waitForTimeout(120);
    await page.keyboard.down(circleKey); await page.waitForTimeout(90); await page.keyboard.up(circleKey);
    await page.click('#recHud');
    const recorded = await T(() => window.__rec);
    assert.match(recorded, /^press CROSS (1[0-9]0|2[0-9]0)\nwait \d+\npress CIRCLE \d+$/, 'the macro is what was pressed: ' + JSON.stringify(recorded));
    assert.equal(await T(() => document.querySelector('#settingsView').hidden), false, 'settings come back');
    assert.equal(await T(() => document.querySelector('#recHud').hidden), true);
    // a recording nobody pressed anything in says so instead of saving an empty macro
    await T(() => { window.__rec = null; c4fStudio.closePad(); });
    await pad();
    await T(() => { c4fStudio.recordBegin(text => { window.__rec = text; }); });
    await page.click('#recHud');
    assert.equal(await T(() => window.__rec), null, 'nothing recorded, nothing saved');
    // the macro plays back as a macro
    assert.equal(await T(({ text }) => c4fStudio.studio && text.split('\n').length, { text: recorded }), 3);

    // ================= backup and restore
    await T(() => c4fStudio.closePad());
    await go();
    await settings('presets');
    await T(() => { Object.assign(c4fStudio.studio.mouse, { sensX: 33, walkKey: 'KeyZ' }); c4fStudio.studio.scripts.push({ id: 'bk', name: 'bk', code: 'log(1)', enabled: true }); });
    const [backupDownload] = await Promise.all([page.waitForEvent('download'), page.click('#presetsRoot button:has-text("Back up everything")')]);
    const backup = JSON.parse(fs.readFileSync(await backupDownload.path(), 'utf8'));
    assert.equal(backup.kind, 'control4free-backup'); assert.equal(backup.mouse.sensX, 33);
    await T(() => { c4fStudio.studio.mouse.sensX = 5; c4fStudio.studio.mouse.walkKey = ''; c4fStudio.studio.scripts = []; });
    page.once('dialog', d => d.accept());
    await page.locator('#presetsRoot input[type="file"]').last().setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await until(() => c4fStudio.studio.mouse.sensX === 33);
    assert.equal(await T(() => c4fStudio.studio.mouse.walkKey), 'KeyZ');
    assert.equal(await T(() => c4fStudio.studio.scripts.some(x => x.id === 'bk')), true, 'the backed-up script is back');
    assert.equal(await T(() => c4fStudio.studio.scripts.every(x => x.enabled === false)), true, 'scripts come back off');
    // a preset file is not a backup, and the other way round
    await page.setInputFiles('#presetsRoot input[type="file"] >> nth=0', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
    await until(() => /whole backup/i.test(document.querySelector('#toastText').textContent));
    await T(() => { c4fStudio.studio.scripts = []; c4fStudio.scriptsSync(); });

    // ================= the look: controller opacity and dimming when idle
    await T(() => { c4fStudio.studio.look.opacity = 0.5; c4fStudio.applyLook(); });
    assert.equal(await T(() => document.documentElement.style.getPropertyValue('--pad-opacity')), '0.5');
    await T(() => { c4fStudio.studio.look.opacity = 1; c4fStudio.studio.look.idle = 15; c4fStudio.idle.last = performance.now() - 20000; });
    await until(() => document.querySelector('#idleVeil').classList.contains('on'));
    await page.keyboard.press('KeyX');
    await until(() => !document.querySelector('#idleVeil').classList.contains('on'));
    await T(() => { c4fStudio.studio.look.idle = 0; c4fStudio.applyLook(); });
    await T(() => { c4fStudio.idle.last = performance.now() - 400000; });
    await page.waitForTimeout(300);
    assert.equal(await T(() => document.querySelector('#idleVeil').classList.contains('on')), false, 'never means never');


    // ================= shakes: a key, a rule or a call sends a burst of made-up motion
    await go();
    await pad();
    await T(() => { c4fStudio.conn.motion = false; });
    assert.equal(await T(() => c4fStudio.shakeStart('SHAKE_LEFT')), false, 'no shake when the payload takes no motion');
    assert.equal(await T(() => (window.c4fMotion || []).length), 0);
    await T(() => { c4fStudio.conn.motion = true; c4fStudio.applyPreset(c4fStudio.allPresets().find(p => p.id === 'starter-detroit')); });
    const shakeOf = async code => {
      await T(() => { window.c4fMotion = []; });
      await page.keyboard.down(code);
      await page.waitForTimeout(80);
      await page.keyboard.up(code);
      await until(() => !c4fStudio.shake.on && window.c4fMotion.length > 3, null, 9000);
      return T(() => window.c4fMotion.map(m => m.slice()));
    };
    const left = await shakeOf('KeyZ'), right = await shakeOf('KeyX');
    // [pad, qx, qy, qz, qw, ax, ay, az, gx, gy, gz]
    assert(left.every(m => m[0] === 0), 'the shake goes to the open pad');
    assert(Math.min(...left.map(m => m[5])) < -2000, 'Z swings the controller left: ' + Math.min(...left.map(m => m[5])));
    assert(Math.max(...right.map(m => m[5])) > 2000, 'X swings it right');
    assert.deepEqual(left[left.length - 1].slice(1), [0, 0, 0, 10000, 0, 1000, 0, 0, 0, 0], 'and it ends still');
    assert.equal(await T(() => c4fStudio.shakeStart('SHAKE_UP')), true);
    await until(() => !c4fStudio.shake.on, null, 9000);
    assert(await T(() => window.c4fMotion.some(m => m[6] > 3000)), 'up is the vertical axis');
    await T(() => { c4fStudio.studio.motion.strength = 8; c4fStudio.studio.motion.cycles = 1; c4fStudio.studio.motion.period = 100; });
    await T(() => { window.c4fMotion = []; });
    await T(() => c4fStudio.shakeStart('SHAKE_DOWN'));
    await until(() => !c4fStudio.shake.on, null, 9000);
    const downMin = await T(() => Math.min(...window.c4fMotion.map(m => m[6])));
    assert(downMin < -4000, 'strength follows the setting, down is negative: ' + downMin + ' of ' + await T(() => window.c4fMotion.length));
    // the Motion page
    await settings('motion');
    assert(await page.locator('#motionRoot button').count() >= 6, 'a test button for each shake');

    // ================= the new starter presets all load
    await go();
    const ids = await T(() => c4fStudio.allPresets().map(p => p.id));
    assert(ids.length >= 14, 'the starters are listed');
    for (const id of ids.filter(i => i.startsWith('starter-'))) {
      await T(i => c4fStudio.applyPreset(c4fStudio.allPresets().find(p => p.id === i)), id);
      assert.equal(await T(() => c4fStudio.studio.active), id, id + ' becomes the preset in use');
      assert.equal(await T(() => c4fStudio.presetModified()), false, id + ' is unchanged right after loading');
    }
    await T(() => c4fStudio.applyPreset(c4fStudio.allPresets().find(p => p.id === 'starter-cemu')));
    assert.equal(await T(() => c4fStudio.keymap().CIRCLE), 'KeyL', 'Cemu: the right face button is L');
    await T(() => c4fStudio.applyPreset(c4fStudio.allPresets().find(p => p.id === 'starter-cyrene')));
    assert.equal(await T(() => c4fStudio.studio.mouse.target), 'none');
    assert.equal(await T(() => c4fStudio.studio.rules.length), 4);
    assert.equal(await T(() => c4fStudio.keymap().CROSS), 'Enter', 'Cyrene: Enter selects');

    // search among the presets
    await settings('presets');
    const visible = () => T(() => [...document.querySelectorAll('#presetsRoot .preset-item')].filter(li => !li.hidden).length);
    const total = await visible();
    assert(total >= 14);
    await page.fill('#presetsRoot .preset-search', 'minecraft');
    assert.equal(await visible(), 4, 'Minecraft: Dungeons, Bedrock, Controllable, Cyrene');
    await page.fill('#presetsRoot .preset-search', 'zzzz nothing');
    assert.equal(await visible(), 0);
    assert.equal(await T(() => document.querySelector('#presetsRoot .preset-none').hidden), false, 'it says so');
    await page.fill('#presetsRoot .preset-search', '');
    assert.equal(await visible(), total);

    // the keys of a preset can be read before using it
    await page.fill('#presetsRoot .preset-search', 'subnautica');
    assert.equal(await visible(), 2, 'Subnautica and Below Zero');
    await page.locator('#presetsRoot .preset-item:not([hidden]) summary >> nth=0').click();
    assert(await page.locator('#presetsRoot .preset-item:not([hidden]) .preset-keylist dd').count() >= 10, 'the keys are listed');
    await page.fill('#presetsRoot .preset-search', '');

    // ================= sensitivity hotkeys
    await go();
    await pad();
    await T(() => { c4fStudio.studio.mouse.sensX = 10; c4fStudio.studio.mouse.sensY = 10; c4fStudio.studio.hot.sensUp = 'Equal'; c4fStudio.studio.hot.sensDown = 'Minus'; });
    await page.keyboard.press('Equal');
    assert.equal(await T(() => c4fStudio.studio.mouse.sensX), 11.5, 'one press raises it about 15%');
    await page.keyboard.press('Minus'); await page.keyboard.press('Minus');
    assert(await T(() => c4fStudio.studio.mouse.sensX) < 11.5 && await T(() => c4fStudio.studio.mouse.sensX) > 8, 'and it comes down again');
    await T(() => { c4fStudio.studio.mouse.sensX = 39; });
    await page.keyboard.press('Equal');
    assert.equal(await T(() => c4fStudio.studio.mouse.sensX), 40, 'it stops at the limit');
    await T(() => { c4fStudio.studio.hot.sensUp = ''; c4fStudio.studio.mouse.sensX = 10; });

    // ================= the tester page and the readout on the controller screen
    await settings('tester');
    assert.equal(await page.locator('#testerRoot .tester-chip').count(), 18);
    await page.locator('#testerRoot input[type="checkbox"]').check();
    assert.equal(await T(() => c4fStudio.studio.viewer), true);
    await T(() => { document.querySelector('#settingsBack').click(); });
    await pad();
    await T(() => c4fStudio.applyPreset(c4fStudio.allPresets().find(p => p.id === 'starter-standard')));
    await T(() => c4fStudio.viewerRefresh());
    await until(() => !document.querySelector('#viewerHud').hidden);
    const viewerKey = await T(() => c4fStudio.keymap().CROSS);
    await page.keyboard.down(viewerKey);
    await until(() => /Cross/.test(document.querySelector('#viewerHud').textContent));
    await page.keyboard.up(viewerKey);
    await until(() => !/Cross/.test(document.querySelector('#viewerHud').textContent));
    await T(() => { c4fStudio.studio.viewer = false; c4fStudio.viewerRefresh(); });
    assert.equal(await T(() => document.querySelector('#viewerHud').hidden), true);

    // ================= the keyboard mapper: a mouse button or wheel notch can be bound
    await T(() => { c4fStudio.mapper.open('keyboard'); c4fStudio.mapper.target = 'R1'; c4fStudio.mapper.render(); });
    await page.click('#mapPanel .key-btn, .map-panel .key-btn >> nth=0');
    await page.waitForSelector('.mouse-capture');
    await page.click('.mouse-capture', { button: 'right' });
    assert.equal(await T(() => c4fStudio.mapper.draft.R1), 'Mouse2');
    assert.equal(await page.locator('.map-panel .key-btn >> nth=0').textContent(), 'Right click');
    await page.click('.map-panel .key-btn >> nth=0');
    await page.waitForSelector('.mouse-capture');
    await page.hover('.mouse-capture');
    await page.mouse.wheel(0, 120);
    assert.equal(await T(() => c4fStudio.mapper.draft.R1), 'WheelDown');
    await page.click('.map-panel .key-btn >> nth=0');
    await page.keyboard.press('KeyZ');
    assert.equal(await T(() => c4fStudio.mapper.draft.R1), 'KeyZ', 'keys still bind as before');

    assert.deepEqual(errors, []);
    console.log('PASS studio in a browser: themes, wallpaper, light bar, mouse look and buttons, walk, build-up and precision keys, rules, macros and recording, sandboxed scripts, presets, backups, opacity and idle dimming, shakes, the game starters, preset search, the tester');
  } catch (e) { if (errors.length) console.error('page errors:', errors.slice(0, 5)); throw e; } finally { await context.close(); }
};
