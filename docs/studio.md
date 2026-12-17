# Studio: presets, mouse, custom controls and looks

Everything here lives in the page's **☰ → All settings**, is saved in this browser, and never touches the PS4
or its payload. Start with **Presets**: a preset keeps the keys, mouse settings, custom controls and scripts
together so a game's setup is one tap away.

## Presets

- **Save** the current setup under a name, **Update** it after changes, **Rename**, **Copy** or **Delete** it.
- **Starter presets** are built in. They are starting points: compare them with the game's own Controls menu
  and adjust. Use **Show the keys** under a preset to read what it sets before loading it, and the search box to
  find one.

  | Preset | Notes |
  |---|---|
  | Standard keyboard | The default keys, mouse off. |
  | GTA V, Detroit: Become Human | Mouse look. Detroit adds shakes: Z / X left and right, wheel up and down. |
  | EA SPORTS FC 25 | From EA's Classic layout. WASD moves, the arrows are the right stick. |
  | Just Shapes & Beats | Move and dash. No source for the game's own defaults was found: check its settings. |
  | Minecraft Dungeons | From the PS4 layout: roll, three artifacts, potion, map. |
  | Hitman 3 | Mouse look, from the PS4 layout. The camera-shoulder and notebook buttons are left unset. |
  | Minecraft Bedrock | Bedrock's controller layout. |
  | Minecraft Java + Controllable (MrCrayfish) | Bedrock-like, because that is how the mod behaves. Its docs list no default buttons, so check the mod's Controls screen. |
  | Minecraft Java launcher (Cyrene Launcher) | The launcher's keyboard controls on a pad: arrows, Enter, Esc, Backspace. Q / E replace Page Up / Down, which switch presets here. |
  | Subnautica, Subnautica: Below Zero | Mouse look. Published lists disagree on a few buttons (swim up and down, sprint): check Options > Controller. |
  | Cemu (Wii U) | Nintendo button positions: A is the right button, B the bottom one. The mouse is the right stick. |
  | Dolphin (GameCube / Wii) | GameCube positions, the mouse is the C-stick, Z and X shake the Wii Remote. |
  | RetroArch | SNES-style RetroPad. |
  | PS4 menus and browser | The captured mouse is a finger on the touchpad. |
- **Export** writes a `.json` file; **Import** reads one. Scripts in an imported preset always start **off**:
  read them, then switch them on yourself.
- While playing, **PageUp** and **PageDown** step through the presets, and the Options menu (☰) has a list.
  Both keys can be changed on the Presets page.
- **Sensitivity keys.** Optionally pick a key to raise and one to lower the mouse sensitivity while playing
  (Mouse page). Each press changes it by about 15%.
- A preset can optionally carry the look (theme, wallpaper, light bar) too.

## Mouse

Turn on **Mouse control**, then in the controller screen press **F2** (or click the hint) to capture the mouse
with the browser's Pointer Lock. **Esc** or **F2** gives it back.

| Setting | What it does |
|---|---|
| Moves | The right stick (look), the left stick, or a finger on the touchpad. |
| Sensitivity | Separate for side to side and up and down. |
| Response curve | Higher is gentler near the middle and quicker at the edge. |
| Smoothing | Evens out jitter. |
| Dead-zone fix | Lets small movements register in games that ignore a stick near the middle. |
| Invert up and down | Flips the vertical axis. |

Mouse buttons and the wheel are keys like any other. On **Keyboard**, choose a control, press its key button,
then click a mouse button or scroll on the box that appears. Defaults in the GTA V starter: left click is R2,
right click is L2.

**Precision and keyboard movement.** A *precision key* slows the mouse while held, for aiming. A *walk key* makes
WASD move the left stick only part of the way. *Build-up* makes the stick ease in instead of jumping to full.
**Mouse flick** (Motion page) turns a fast mouse swipe into a shake. **Nothing** is also a choice for what the mouse
moves, for presets where it only clicks.

If capturing fails, click the page once and try again; the browser only grants Pointer Lock after a click or key press.

## Custom controls

### Rules

A rule listens for one key, mouse button or wheel notch and presses one or more controls:

- **Hold**: pressed while the trigger is held.
- **Toggle**: press once to hold, again to let go.
- **Rapid fire**: taps over and over while held (1 to 30 taps a second).
- **Macro**: plays a sequence. One step per line:

```
press CROSS+R1 80     # press both for 80 ms
wait 120
press CIRCLE          # 50 ms by default
```

  A macro can loop while the trigger is held.

### Scripts

For anything a rule can't do, write JavaScript. A script runs in a sandboxed worker: no network, no storage and
no access to the page. A script that stops answering for about half a second is switched off.

```js
on('key',  (code, down) => …)   // keys, Mouse0…Mouse4, WheelUp, WheelDown
on('tick', dt => …)             // every frame
on('mouse', (dx, dy) => …)      // movement while captured

press('CROSS')   release('CROSS')   tap('CROSS', 60)
setStick('right', x, y)         // -1 to 1; setStick('right', null) lets go
setTrigger('left', 0.5)
touch(x, y)   untouch()         // 0 to 1
led('#ff0000')                  // light bar colour; led(null) clears
await wait(200)
log('shown under the script')
```

The Custom controls page has working examples to start from.

## Motion: shakes

Some games, Detroit: Become Human among them, ask for the controller to be shaken. The **Motion** page sets the
strength, speed and number of swings, and has a test button for each of the six shakes (left, right, up, down,
forward, back). A shake can be the output of a rule (a key, a mouse button or the wheel), a macro line
(`SHAKE_LEFT`) or a script (`shake('left')`). It needs a payload that takes motion, and the controller screen
open. The shake goes to the PS4 controller you are using.

## Recording, backups, the tester

- **Record a macro** in the macro editor: press the controls you want and tap the banner to stop; the timing is
  kept (up to 200 steps and five minutes).
- **Back up everything** (presets, settings, custom controls) to one file on the Presets page, and restore it
  later. Scripts in a backup come back switched off.
- **Tester** shows what is being sent right now from every source. An optional readout at the top left of the
  controller screen shows the buttons being pressed while you play.
- **Controller screen**: lower the controls' opacity, or dim the screen after a time with no input.

## Looks

- **Colour mode**: dark, light, or follow the device. Eight ready-made colour schemes.
- **Keep text readable**: if the wallpaper (the Midnight scheme counts) is dark while the colour mode is light, or the
  other way round, the page switches to the palette that can be read. It is on by default and can be turned off.
- **Wallpaper**: a picture, a GIF or a video from the device (kept in the browser, not uploaded), a web address, a
  colour or a gradient, with fit, dimming and blur.
- **Custom CSS**: your own rules for the whole page.
- **Light bar**: the glowing strip on the touchpad and the glow around the screen. Follow the PS4, solid,
  rainbow, breathing, fade or react to presses. With a linked DualShock 4 or DualSense (experimental) it can be
  shown on the real controller. The PS4 still decides the console's own light-bar colour.

## If a look breaks the page

Add `?safe` to the page's address. Custom CSS, wallpaper and scripts are off for that visit, so the settings
can be fixed.
