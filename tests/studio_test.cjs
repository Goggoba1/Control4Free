// Presets, mouse look, rules, macros, scripts' sanitising and the look: the pure logic of the studio.
// The block is cut out of the shipped page, so what is tested is what ships.
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), assert = require('node:assert/strict');
const page = fs.readFileSync(path.join(__dirname, '..', 'client', 'index.html'), 'utf8');
function between(start, end, from = 0) {
  const a = page.indexOf(start, from), b = page.indexOf(end, a);
  assert(a > 0 && b > a, 'markers: ' + start);
  return page.slice(a, b);
}
const keyActions = between('const KEY_ACTIONS = [', '\n    ];\n') + '\n    ];\n';
const validKey = between('function validKey(code) {', '\n    function loadKeys');
const defaultKeys = 'const defaultKeys = () => Object.fromEntries(KEY_ACTIONS.map(([action, , code]) => [action, code]));';
const shakeActions = between('const SHAKE_ACTIONS = ', '\n') + '\n';
const keyHelper = 'const key = map => Object.assign({}, none, map);';
const pureSrc = between('// studio:pure begin', '// studio:pure end');
assert(pureSrc.includes(keyHelper), 'starterPresets still builds keymaps with key()');
// the starters' raw keymaps are recorded, so a key that sanitising would silently drop is caught
const pure = pureSrc.replace(keyHelper, 'const key = map => { (globalThis.rawKeymaps = globalThis.rawKeymaps || []).push(map); return Object.assign({}, none, map); };');
const ctx = vm.createContext({ Math, JSON, Object, Array, Number, Set, String, RegExp, console });
vm.runInContext('const tr = s => s;\n' + keyActions + shakeActions + defaultKeys + '\n' + validKey + '\nthis.Studio = ' + pure.replace('const Studio = ', '').replace(/;\s*$/, '') + ';\nthis.validKey = validKey; this.ACTIONS = KEY_ACTIONS.map(a => a[0]);', ctx);
const { Studio, validKey: vk, ACTIONS } = ctx;
const clone = v => JSON.parse(JSON.stringify(v));
// Values made inside the sandbox have their own Array and Object, so compare what they say, not what they are.
const same = (a, b, m) => assert.equal(JSON.stringify(a), JSON.stringify(b), m);
const differ = (a, b, m) => assert.notEqual(JSON.stringify(a), JSON.stringify(b), m);

// ---- keys: mouse buttons and the wheel are key codes now
for (const code of ['Mouse0', 'Mouse1', 'Mouse2', 'Mouse3', 'Mouse4', 'WheelUp', 'WheelDown', 'KeyW', 'Space', ''])
  assert(vk(code), 'valid: ' + code);
for (const code of ['Mouse5', 'Mouse', 'WheelLeft', 'Foo', 'ControlLeft', 'mouse0', 'Mouse00', 5, null])
  assert(!vk(code), 'invalid: ' + code);

// ---- mouse movement -> stick
const { mouseAxis, smoothStep, stickByte } = Studio;
assert.equal(mouseAxis(0, 16, 10, 1.3, 0.1), 0);
assert.equal(mouseAxis(NaN, 16, 10, 1.3, 0.1), 0);
assert(mouseAxis(5, 16, 10, 1, 0) > 0 && mouseAxis(-5, 16, 10, 1, 0) < 0, 'sign follows the movement');
assert.equal(mouseAxis(5, 16, 10, 1.3, 0), -mouseAxis(-5, 16, 10, 1.3, 0), 'symmetric');
assert.equal(mouseAxis(100000, 1, 40, 3, 0), 1, 'saturates');
assert.equal(mouseAxis(-100000, 1, 40, 3, 0), -1);
assert(Math.abs(mouseAxis(1, 16, 1, 1.3, 0.2)) >= 0.2, 'the smallest move clears the dead zone');
let prev = 0;
for (const counts of [1, 2, 4, 8, 16, 32]) { const v = mouseAxis(counts, 16, 10, 1.4, 0.1); assert(v >= prev, 'monotonic'); prev = v; }
assert(mouseAxis(3, 16, 10, 2.5, 0) < mouseAxis(3, 16, 10, 1, 0), 'a steeper curve keeps small moves gentler');
assert(mouseAxis(3, 8, 10, 1, 0) > mouseAxis(3, 16, 10, 1, 0), 'the same counts in less time are faster');
assert.equal(smoothStep(0.7, 0.2, 0, 16.67), 0.2, 'no smoothing passes the target through');
let v = 1; for (let i = 0; i < 200; i++) v = smoothStep(v, 0, 0.5, 16.67);
assert.equal(v, 0, 'a decaying value settles on exactly zero');
assert(Math.abs(smoothStep(smoothStep(0, 1, 0.5, 16.67), 1, 0.5, 16.67) - smoothStep(0, 1, 0.5, 33.34)) < 1e-9, 'smoothing is frame-rate independent');
same([-1, 0, 1, 2, -2, 0.5].map(stickByte), [0, 128, 255, 255, 0, 192]);

// ---- macros
const macro = src => Studio.parseMacro(src);
same(clone(macro('press CROSS 80\n\n# a note\nwait 120   # trailing\nhold R1+CROSS')),
  { steps: [{ t: 'press', actions: ['CROSS'], ms: 80 }, { t: 'wait', ms: 120 }, { t: 'press', actions: ['R1', 'CROSS'], ms: 50 }], error: '', line: 0 });
same(clone(macro('')), { steps: [], error: '', line: 0 });
same(clone(macro('press cross 10')).steps[0].actions, ['CROSS'], 'controls are case-insensitive');
for (const [src, message, line] of [['press BOGUS 10', 'Unknown control', 1], ['press CROSS+ZZZ', 'Unknown control', 1], ['jump', 'Unknown step', 1],
  ['wait 99999', 'Time must be 0 to 60000 ms', 1], ['press CROSS -5', 'Time must be 0 to 60000 ms', 1], ['wait abc', 'Time must be 0 to 60000 ms', 1],
  ['press CROSS 10\nwait', 'Time must be 0 to 60000 ms', 2], ['press CROSS 10\n\n\nbad', 'Unknown step', 4]]) {
  const r = macro(src);
  assert.equal(r.error, message, src); assert.equal(r.line, line, src); assert.equal(r.steps.length, 0, 'a broken macro plays nothing');
}
assert.equal(macro('wait 0\n'.repeat(201)).error, 'This macro is too long');
assert.equal(macro('wait 60000\n'.repeat(6)).error, 'This macro is too long', 'five minutes is the most');
assert.equal(macro('wait 60000\n'.repeat(5)).error, '');
same(clone(macro('press __proto__ 1')).steps, []);

// ---- rules
const rules = Studio.sanitizeRules;
same(rules('nope'), []);
same(rules([null, 5, 'x', {}, { mode: 'fly' }]), []);
const r1 = clone(rules([{ id: 'a', name: 'x'.repeat(200), trigger: 'Mouse0', mode: 'turbo', outputs: ['CROSS', 'CROSS', 'NOPE', 'R2'], rate: 999 },
  { id: 'a', trigger: 'Bogus', mode: 'hold', outputs: [], enabled: false }]));
assert.equal(r1.length, 2);
assert.equal(r1[0].name.length, 60); same(r1[0].outputs, ['CROSS', 'R2']); assert.equal(r1[0].rate, 30); assert.equal(r1[0].trigger, 'Mouse0');
assert.notEqual(r1[0].id, r1[1].id, 'a repeated id is replaced'); assert.equal(r1[1].trigger, ''); assert.equal(r1[1].enabled, false);
assert.equal(rules(Array.from({ length: 80 }, () => ({ mode: 'hold' }))).length, 50, 'at most fifty');
assert(rules([{ mode: 'hold', id: '../../x<script>' }])[0].id.match(/^[A-Za-z0-9_-]+$/), 'ids stay plain');

// ---- scripts never start by themselves when they came from a file
const code = 'on("key", () => {})';
same(clone(Studio.sanitizeScripts([{ id: 's1', name: 'a', code, enabled: true }], false)), [{ id: 's1', name: 'a', code, enabled: true }]);
assert.equal(Studio.sanitizeScripts([{ id: 's1', name: 'a', code, enabled: true }], true)[0].enabled, false, 'imported scripts start off');
assert.equal(Studio.sanitizeScripts([{ code, enabled: 'yes' }], false)[0].enabled, false, 'only a real true counts');
assert.equal(Studio.sanitizeScripts([{ code: 'x'.repeat(50000) }], false)[0].code.length, 40000);
assert.equal(Studio.sanitizeScripts(Array.from({ length: 30 }, () => ({ code })), false).length, 20);

// ---- the look
const L = Studio.sanitizeLook;
same(clone(L({})), clone(Studio.LOOK_DEFAULTS));
same(clone(L(null)), clone(Studio.LOOK_DEFAULTS));
const odd = L({ theme: 'neon', wp: { type: 'url', url: 'javascript:alert(1)', color: 'red', dim: 9, blur: -3, angle: 1000, fit: 'zoom' },
  css: 'a'.repeat(30000), led: { mode: 'disco', c1: '#12', speed: 99, bright: 0, thick: 50, edge: 2 } });
assert.equal(odd.theme, 'dark'); assert.equal(odd.wp.type, 'default', 'a web address must be http or https');
assert.equal(odd.wp.color, Studio.LOOK_DEFAULTS.wp.color); assert.equal(odd.wp.dim, 0.85); assert.equal(odd.wp.blur, 0); assert.equal(odd.wp.angle, 360); assert.equal(odd.wp.fit, 'cover');
assert.equal(odd.css.length, 20000); assert.equal(odd.led.mode, 'follow'); assert.equal(odd.led.c1, Studio.LOOK_DEFAULTS.led.c1);
assert.equal(odd.led.speed, 10); assert.equal(odd.led.bright, 0.15); assert.equal(odd.led.thick, 3); assert.equal(odd.led.edge, 1);
for (const bad of ['http://x/a b.png', 'http://x/a"b', "http://x/a'b", 'http://x/a(b)', 'ftp://x/a.png', 'https://', 'data:image/png;base64,AAAA'])
  assert.equal(L({ wp: { type: 'url', url: bad } }).wp.type, 'default', bad);
assert.equal(L({ wp: { type: 'url', url: ' https://example.com/a.png?x=1 ' } }).wp.url, 'https://example.com/a.png?x=1');
assert.equal(L({ wp: { type: 'image' } }).wp.type, 'default', 'a wallpaper file needs its record');
assert.equal(L({ wp: { type: 'image', media: { kind: 'image', name: 'a.png' } } }).wp.type, 'image');
assert.equal(L({ wp: { type: 'video', media: { kind: 'exe' } } }).wp.type, 'default');
const portable = Studio.portableLook({ wp: { type: 'video', media: { kind: 'video', name: 'v.mp4' } } });
assert.equal(portable.wp.type, 'default'); assert.equal(portable.wp.media, null, 'presets never carry a wallpaper file');
assert.equal(Studio.portableLook({ wp: { type: 'gradient', g1: '#112233' } }).wp.type, 'gradient');

// ---- the light bar
const led = o => Object.assign({}, Studio.LOOK_DEFAULTS.led, o);
same(Studio.ledColor(led({ mode: 'follow' }), [1, 2, 3], 500, 0), [1, 2, 3]);
same(Studio.ledColor(led({ mode: 'solid', c1: '#ff8000' }), [1, 2, 3], 500, 0), [255, 128, 0]);
for (let t = 0; t < 5000; t += 137) for (const mode of ['rainbow', 'breathe', 'fade', 'react']) {
  const c = Studio.ledColor(led({ mode, c1: '#ff0000', c2: '#0000ff' }), [0, 0, 0], t, 0.5);
  assert(c.length === 3 && c.every(n => Number.isInteger(n) && n >= 0 && n <= 255), mode + ' stays a colour');
}
differ(Studio.ledColor(led({ mode: 'rainbow' }), [], 0, 0), Studio.ledColor(led({ mode: 'rainbow' }), [], 2000, 0), 'the rainbow moves');
same(Studio.ledColor(led({ mode: 'react', c1: '#102030' }), [], 0, 0), [16, 32, 48]);
assert(Studio.ledColor(led({ mode: 'react', c1: '#102030' }), [], 0, 1).every((n, i) => n > [16, 32, 48][i]), 'a press brightens it');
assert(Studio.ledAnimated(led({ mode: 'rainbow' })) && !Studio.ledAnimated(led({ mode: 'solid' })) && !Studio.ledAnimated(led({ mode: 'follow' })));

// ---- keymaps and presets
const km = Studio.sanitizeKeymap({ CROSS: 'Space', CIRCLE: 'Space', SQUARE: 'Mouse0', TRIANGLE: 'Nope', L1: 'WheelUp', __proto__: { R1: 'KeyZ' } });
assert.equal(km.CROSS, 'Space'); assert.equal(km.CIRCLE, '', 'a key drives one control'); assert.equal(km.SQUARE, 'Mouse0');
assert.equal(km.TRIANGLE, ''); assert.equal(km.L1, 'WheelUp'); assert.equal(km.R1, '', 'inherited keys are ignored');
same(Object.keys(km), ACTIONS, 'every control is present, in order');
assert.equal(Studio.sanitizePreset({ keymap: {} }, false), null, 'a preset needs a name');
assert.equal(Studio.sanitizePreset('x', false), null);
assert.equal(Studio.sanitizePreset(null, false), null);
const made = Studio.sanitizePreset({ name: '  GTA  ', id: 'bad id!', keymap: { CROSS: 'Mouse2' }, scripts: [{ code, enabled: true }],
  look: { wp: { type: 'image', media: { kind: 'image', name: 'x' } } }, mouse: { enabled: true, sensX: 999 } }, true);
assert.equal(made.name, 'GTA'); assert(/^[A-Za-z0-9_-]+$/.test(made.id)); assert.equal(made.keymap.CROSS, 'Mouse2');
assert.equal(made.scripts[0].enabled, false); assert.equal(made.look.wp.type, 'default'); assert.equal(made.mouse.sensX, 40); assert.equal(made.builtin, false);
assert.equal(Studio.sanitizePreset({ name: 'A', builtin: true }, false).builtin, false, 'a file cannot claim to be a starter');
const polluted = Studio.sanitizePreset(JSON.parse('{"name":"p","__proto__":{"polluted":1},"mouse":{"__proto__":{"polluted":1}},"keymap":{"constructor":"KeyA"}}'), true);
assert.equal(({}).polluted, undefined); assert.equal(polluted.polluted, undefined);

const starters = Studio.starterPresets();
assert.equal(starters.length, 16); assert(starters.every(p => p.builtin));
assert.equal(new Set(starters.map(p => p.id)).size, 16);
same(starters.map(p => p.name).filter(n => /GTA|Detroit/.test(n)).length, 2, 'GTA V and Detroit are included');
for (const re of [/FC 25/, /Just Shapes/, /Dungeons/, /Hitman 3/, /Bedrock/, /Cyrene/, /Controllable/, /Cemu/, /Dolphin/, /RetroArch/, /menus/, /^Subnautica \(/, /Below Zero/])
  assert(starters.some(p => re.test(p.name)), 'a starter for ' + re);
// every key a starter asks for is kept: none is invalid, doubled, or one of the page's own hotkeys
const raw = ctx.rawKeymaps;
assert.equal(raw.length, 15, 'every starter but the standard one lists its keys');
for (const m of raw) {
  const asked = Object.entries(m).filter(([, c]) => c);
  assert.equal(new Set(asked.map(a => a[1])).size, asked.length, 'a key is used twice: ' + JSON.stringify(m));
  for (const [action, code] of asked) {
    assert(ACTIONS.includes(action), 'unknown action ' + action);
    assert(vk(code), 'invalid key ' + code);
    assert(!['F2', 'PageUp', 'PageDown'].includes(code), code + ' is a page hotkey');
  }
}
for (const p of starters) {
  const kept = new Set(Object.values(p.keymap).filter(Boolean));
  for (const r of p.rules) {
    assert(vk(r.trigger) && r.trigger, p.name + ': rule trigger ' + r.trigger);
    assert(!kept.has(r.trigger), p.name + ': ' + r.trigger + ' is both a button key and a rule trigger');
    assert(r.outputs.length > 0, p.name + ': a rule does something');
  }
  assert(p.notes.length > 20 && p.notes.length <= 400, p.name + ': notes fit');
}
const shakeOf = name => starters.find(p => p.name.includes(name)).rules.flatMap(r => clone(r.outputs));
same(shakeOf('Detroit').sort(), ['SHAKE_DOWN', 'SHAKE_LEFT', 'SHAKE_RIGHT', 'SHAKE_UP'], 'Detroit shakes');
assert(shakeOf('Dolphin').includes('SHAKE_FORWARD'));
const gta = starters.find(p => /GTA/.test(p.name)), detroit = starters.find(p => /Detroit/.test(p.name));
assert.equal(gta.keymap.R2, 'Mouse0'); assert.equal(gta.keymap.L2, 'Mouse2'); assert(gta.mouse.enabled && gta.mouse.target === 'rs');
assert.equal(gta.rules.length, 1); assert.equal(gta.rules[0].mode, 'turbo'); same(clone(gta.rules[0].outputs), ['CROSS']);
assert.equal(detroit.keymap.CROSS, 'Mouse0'); assert(detroit.mouse.enabled);
for (const p of starters) {
  const keys = Object.values(p.keymap).filter(Boolean);
  assert.equal(new Set(keys).size, keys.length, p.name + ': no key is used twice');
  assert(p.scripts.length === 0, 'starters carry no code');
  assert.equal(Studio.fingerprint(Studio.sanitizePreset(clone(p), false)), Studio.fingerprint(p), p.name + ': saving and loading changes nothing');
}
const std = starters[0];
same(clone(std.keymap), clone(Studio.sanitizeKeymap(vm.runInContext('defaultKeys()', ctx))));
assert.equal(std.mouse.enabled, false);

const fp = Studio.fingerprint(gta), edited = clone(gta);
edited.keymap.CROSS = 'KeyZ'; assert.notEqual(Studio.fingerprint(edited), fp, 'a key change is noticed');
const e2 = clone(gta); e2.mouse.sensX += 1; assert.notEqual(Studio.fingerprint(e2), fp, 'a mouse change is noticed');
const e3 = clone(gta); e3.rules[0].rate += 1; assert.notEqual(Studio.fingerprint(e3), fp, 'a rule change is noticed');
const e4 = clone(gta); e4.name = 'other'; e4.notes = 'x'; e4.id = 'other'; assert.equal(Studio.fingerprint(e4), fp, 'a name is not a setting');

// a mouse setting set from a file cannot leave its range
const mouse = Studio.sanitizeMouse({ enabled: 'yes', target: 'gyro', sensX: -5, sensY: 'fast', curve: 99, smooth: 5, anti: -1, invertY: 1 });
same(clone(mouse), { enabled: false, target: 'rs', sensX: 1, sensY: 10, invertY: false, curve: 3, smooth: 0.9, anti: 0, autoCapture: true,
  precisionKey: '', precision: 0.4, walkKey: '', walk: 0.5, ramp: 0, flick: false, flickPower: 5 });

// ---- keyboard movement and precision: keys and ranges
const mv = Studio.sanitizeMouse({ precisionKey: 'ShiftLeft', precision: 0, walkKey: 'Mouse3', walk: 5, ramp: 9999 });
assert.equal(mv.precisionKey, 'ShiftLeft'); assert.equal(mv.precision, 0.1, 'precision cannot reach zero'); assert.equal(mv.walkKey, 'Mouse3');
assert.equal(mv.walk, 0.9); assert.equal(mv.ramp, 600);
const bad = Studio.sanitizeMouse({ precisionKey: 'ControlLeft', walkKey: { a: 1 }, ramp: 'slow' });
assert.equal(bad.precisionKey, ''); assert.equal(bad.walkKey, ''); assert.equal(bad.ramp, 0);

// ---- the look: controller opacity and idle dimming
const lk = Studio.sanitizeLook({ opacity: 0, idle: 45 });
assert.equal(lk.opacity, 0.25); assert.equal(lk.idle, 0, 'only the offered idle times are kept');
assert.equal(Studio.sanitizeLook({ idle: 60, opacity: 0.5 }).idle, 60);

// ---- recording: what was pressed becomes macro text
const rec = Studio.recordToMacro;
assert.equal(rec([], 1000), '');
assert.equal(rec([{ t: 0, actions: [] }, { t: 200, actions: ['CROSS'] }, { t: 300, actions: [] }], 900), 'press CROSS 100', 'waits before the first press and after the last are dropped');
assert.equal(rec([{ t: 100, actions: ['CROSS'] }, { t: 180, actions: ['CROSS', 'R1'] }, { t: 300, actions: [] }, { t: 500, actions: ['CIRCLE'] }, { t: 560, actions: [] }], 600),
  'press CROSS 80\npress CROSS+R1 120\nwait 200\npress CIRCLE 60', 'overlaps are exact, and equal neighbours merge');
assert.equal(rec([{ t: 0, actions: ['CROSS', 'NOPE'] }, { t: 100, actions: [] }], 100), 'press CROSS 100', 'only real controls');
assert.equal(rec([{ t: 0, actions: ['CROSS'] }, { t: 4, actions: [] }, { t: 100, actions: ['CIRCLE'] }], 160), 'press CIRCLE 60', 'blips shorter than 10 ms are ignored');
const long = []; for (let i = 0; i < 1000; i++) long.push({ t: i * 100, actions: i % 2 ? [] : ['CROSS'] });
const longText = rec(long, 100000);
assert(longText.length <= 4000 && longText.split('\n').length <= 200, 'a recording fits in a macro');
assert(!Studio.parseMacro(longText).error, 'and it plays back');
for (const text of ['press CROSS+R1 80\nwait 120\npress CIRCLE 50']) assert.equal(rec([{ t: 0, actions: ['CROSS', 'R1'] }, { t: 80, actions: [] }, { t: 200, actions: ['CIRCLE'] }, { t: 250, actions: [] }], 250), text, 'round trip with the macro language');

// ---- backup: one file, nothing risky comes back switched on
assert.equal(Studio.sanitizeBackup({ kind: 'other' }), null); assert.equal(Studio.sanitizeBackup(null), null); assert.equal(Studio.sanitizeBackup([]), null);
const back = Studio.sanitizeBackup({ kind: 'control4free-backup', v: 1, scripts: [{ name: 'x', code: 'press("UP")', enabled: true }], presets: [clone(gta), { nope: 1 }],
  look: { wp: { type: 'image', media: { kind: 'image', name: 'a.png' } } }, active: 'bad id!', mouse: { sensX: 99 }, __proto__: { polluted: 1 } });
assert.equal(back.scripts[0].enabled, false, 'scripts arrive off'); assert.equal(back.presets.length, 1, 'bad presets are dropped');
assert.equal(back.look.wp.type, 'default', 'no wallpaper file travels'); assert.equal(back.active, ''); assert.equal(back.mouse.sensX, 40);
assert.equal({}.polluted, undefined);

// ---- readable text: the palette follows a wallpaper that would clash with the chosen mode
const midnight = { type: 'gradient', g1: '#05060d', g2: '#1b1440', dim: 0.25 }, blossom = { type: 'gradient', g1: '#fde7ef', g2: '#c9d8ff', dim: 0.25 };
assert.equal(Studio.readableTheme('light', midnight), 'dark', 'a dark wallpaper under the light page gets light text');
assert.equal(Studio.readableTheme('dark', midnight), 'dark');
assert.equal(Studio.readableTheme('dark', blossom), 'light', 'a pale wallpaper under the dark page gets dark text');
assert.equal(Studio.readableTheme('light', blossom), 'light');
assert.equal(Studio.readableTheme('light', { type: 'default', dim: 0.25 }), 'light', 'the built-in backdrops fit their own mode');
assert.equal(Studio.readableTheme('light', { type: 'image', dim: 0.25 }), 'light', 'a picture is unknown until it is measured');
assert.equal(Studio.readableTheme('light', { type: 'image', dim: 0.25 }, 0.02), 'dark', 'and then it counts');
assert.equal(Studio.readableTheme('dark', { type: 'image', dim: 0.1 }, 0.9), 'light');
assert.equal(Studio.readableTheme('dark', { type: 'color', color: '#808080', dim: 0 }), 'dark', 'in between, the chosen mode stays');
assert(Studio.luma('#ffffff') > 0.99 && Studio.luma('#000000') === 0);
assert.equal(Studio.sanitizeLook({}).readable, true); assert.equal(Studio.sanitizeLook({ readable: false }).readable, false);

// ---- shakes
assert.equal(Studio.sanitizeMouse({ target: 'none', flick: true, flickPower: 99 }).target, 'none');
assert.equal(Studio.sanitizeMouse({ flickPower: 99 }).flickPower, 10); assert.equal(Studio.sanitizeMouse({ flick: 'yes' }).flick, false);
assert.deepEqual(JSON.parse(JSON.stringify(Studio.sanitizeMotion({ strength: 99, period: 1, cycles: 50 }))), { strength: 8, period: 80, cycles: 5 });
assert.deepEqual(JSON.parse(JSON.stringify(Studio.sanitizeMotion(null))), JSON.parse(JSON.stringify(Studio.MOTION_DEFAULTS)));
const set = Studio.MOTION_DEFAULTS;
assert.equal(Studio.shakeSample(0, 1, -1, set), null); assert.equal(Studio.shakeSample(0, 1, set.period * set.cycles, set), null, 'it ends');
assert.deepEqual(JSON.parse(JSON.stringify(Studio.shakeSample(0, 1, 0, set))), { accel: [0, 1, 0], gyro: [0, 0, 0] }, 'it starts from rest');
let peakL = 0, peakR = 0; for (let u = 0; u < 300; u += 5) { peakL = Math.min(peakL, Studio.shakeSample(0, -1, u, set).accel[0]); peakR = Math.max(peakR, Studio.shakeSample(0, 1, u, set).accel[0]); }
assert(peakR > 2 && peakL < -2, 'a shake pushes along its axis, both ways');
const first = u => Studio.shakeSample(0, 1, u, set).accel[0], firstL = u => Studio.shakeSample(0, -1, u, set).accel[0];
assert(first(set.period / 4) > 0 && firstL(set.period / 4) < 0, 'left and right start in opposite directions');
const upS = Studio.shakeSample(1, 1, set.period / 4, set); assert(upS.accel[1] > 1 && upS.accel[0] === 0, 'up and down shake along y, on top of gravity');
const fwd = Studio.shakeSample(2, -1, set.period / 4, set); assert(fwd.accel[2] < 0 && fwd.accel[1] === 1);
for (let u = 0; u < 300; u += 3) { const sm = Studio.shakeSample(1, 1, u, Studio.sanitizeMotion({ strength: 8 })); if (sm) assert(sm.accel.every(v => Math.abs(v) <= 16) && sm.gyro.every(v => Math.abs(v) <= 35), 'inside what the payload accepts'); }
const shakeRule = Studio.sanitizeRules([{ trigger: 'KeyZ', mode: 'hold', outputs: ['SHAKE_LEFT', 'CROSS', 'SHAKE_NOPE'] }])[0];
assert.deepEqual(JSON.parse(JSON.stringify(shakeRule.outputs)), ['SHAKE_LEFT', 'CROSS'], 'rules can shake');
assert(!Studio.parseMacro('press SHAKE_UP 100\nwait 400\npress SHAKE_DOWN 100').error, 'and macros');
assert.equal(Studio.sanitizeKeymap({ SHAKE_LEFT: 'KeyZ' }).SHAKE_LEFT, undefined, 'but the keyboard layout has no shake rows');
assert.deepEqual(JSON.parse(JSON.stringify(Studio.sanitizeBackup({ kind: 'control4free-backup', motion: { strength: 2 } }).motion)), { strength: 2, period: 150, cycles: 2 });

console.log('PASS studio: mouse maths, macros and recording, rules, scripts off on import, look limits, light bar, presets, starters and backups');
