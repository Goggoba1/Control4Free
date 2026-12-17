# Studio: presets, mouse, custom controls and looks

Everything here lives in the page's **☰ → All settings**, is saved in this browser, and never touches the PS4
or its payload. Start with **Presets**: a preset keeps the keys, mouse settings, custom controls and scripts
together so a game's setup is one tap away.

## Presets

- **Save** the current setup under a name, **Update** it after changes, **Rename**, **Copy** or **Delete** it.
- **Starter presets** for *GTA V* and *Detroit: Become Human* (mouse + keyboard) are built in. They are a
  starting point: compare them with the game's own Controls menu and adjust.
- **Export** writes a `.json` file; **Import** reads one. Scripts in an imported preset always start **off**:
  read them, then switch them on yourself.
- While playing, **PageUp** and **PageDown** step through the presets, and the Options menu (☰) has a list.
  Both keys can be changed on the Presets page.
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

## Looks

- **Colour mode**: dark, light, or follow the device. Eight ready-made colour schemes.
- **Wallpaper**: a picture, a GIF or a video from the device (kept in the browser, not uploaded), a web address, a
  colour or a gradient, with fit, dimming and blur.
- **Custom CSS**: your own rules for the whole page.
- **Light bar**: the glowing strip on the touchpad and the glow around the screen. Follow the PS4, solid,
  rainbow, breathing, fade or react to presses. With a linked DualShock 4 or DualSense (experimental) it can be
  shown on the real controller. The PS4 still decides the console's own light-bar colour.

## If a look breaks the page

Add `?safe` to the page's address. Custom CSS, wallpaper and scripts are off for that visit, so the settings
can be fixed.
