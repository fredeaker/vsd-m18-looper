# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A four-track live looper (Drums, Bass, Synth, Orchestra) for the VSD Stream Dock M18, a USB pad with 15 LCD keys and 3 plain buttons. The whole app is `m18-looper.html`: inline CSS, markup and one classic `<script>`, with no dependencies, network requests or build step. Workers are created from Blob URLs so it stays one self-contained file.

## Commands

There is no build or linter. To run it, open `m18-looper.html` in desktop Chrome or Edge (WebHID and Web MIDI are needed for the hardware and clock; the on-screen keys work without the M18).

```bash
node --test                                    # all tests, including a syntax check
node --test --test-name-pattern="song file"    # matching tests only
LOOPER=/path/to/other.html node --test         # the same tests against another copy
```

`tests/harness.js` runs the real script in a Node `vm` with stand-ins for the browser; `boot().run(code)` evaluates code inside it. It relies on `<script>` and `</script>` each being alone on their line. Anything about real sound, layout, MIDI or HID has to be checked in a browser. The HTML file has CRLF line endings; keep them.

The CSS and script are formatted with Prettier 3 (`printWidth: 120, singleQuote: true`), applied to the contents of `<style>` and `<script>` only, so the tags stay alone on their lines. Navigate by the `/* ───── Section ───── */` banner comments, and truncate grep output (help text and templates have long lines).

## Architecture

### State
- `S` is the persisted song and settings, built by `fresh()` and saved to localStorage key `m18looper` (at most 400 ms later, and on `pagehide`). Saved and imported songs go through `cleanSong()`, which rebuilds `S` field by field, so **every field added to `fresh()` also needs a line in `cleanSong()`** or it is lost on reload. A save that can't be read in full is kept in `m18backup`.
- `T` is the transport and is not persisted. The keys `from`, `trash` and `undone` are stripped on save: `from` stops a just-recorded event sounding again before its next pass, `trash` holds cleared content for restore, and `undone` holds undone layers for redo.
- Imported audio bytes live in IndexedDB (`m18looper`, store `audio`). `S.smp` holds only metadata; `SB` holds decoded buffers. Built-in sounds are referenced by numeric index, user sounds by `'u:…'` strings (`isU`), so reordering `PATCHES`, `KITDEF`/`KITN` or `DRUMS` changes saved songs.
- `S.sections[pattern A–D][track]` is `{len (bars), layers:[{id, at, ev:[…]}]}`. Each recording pass over a loop makes one layer, which is the unit of undo. `setLen` never changes notes; those past the end are hidden. `doubleLen` copies them.
- After replacing `S` as a whole, call `songChanged()`. Song files (`.m18song`) are read by `unpackSong`, which gives samples new ids.
- Events store scale degrees, not MIDI notes: `{t, d, p, oct, v, l, ch}` (tick, degree or drum pad, sound, octave, velocity, length, chord type). Pitch is resolved at playback, so changing key, scale or chord progression transposes existing loops.

### Timing
- Time is in ticks: `PPQ=96`, `BAR=384`. `tickTime`/`timeTick` convert to and from AudioContext seconds, anchored at `T.aTick`/`T.aTime`, with swing applied by `warp`/`unwarp`. Stored ticks are always unswung.
- Any change to tempo or swing during playback must go through `reanchor(fn)`, or the position jumps.
- A Worker timer calls `heartbeat()` every 20 ms, so playback continues in background tabs. `run()` schedules 100 ms ahead by calling `doTick(t)` once per tick. `doTick` handles pattern switches, click, pump, loop events, auto chords, sample loops and held-pad repeats.
- Schedule sound at the time passed in, not at `ctx.currentTime`. Recording subtracts `latency()`.
- Change key or scale through `setKey()`. During playback it waits in `T.key` until `doTick` applies it on the next bar; `keyNow()` includes a waiting change.
- With an external MIDI clock (`S.clk`), `CLK` fits a line through recent pulses and moves the anchor and `S.bpm` itself; `setBpm` then does nothing.

### Sound
`voicesFor(k, ev, time, src, shift)` is the entry point for both live and looped notes, and leads to `playDrum` or `playNote`. It returns voices with `rel(time)` and `kill(time)`. `src` (`'live'` or `'loop'`) decides what stop, mute and pattern changes cut off. Drums are synthesised into buffers lazily, one at a time, so playback does not stall. Plucked and struck notes (`ks`, `modal`) are rendered ahead of time in a Worker by `warmPlucks()`, and on the spot if one is missing. `wsola` and `pluckData` are stringified into Workers, so they must not reference outer variables (`pluckData` may use the helpers listed in `PLUCKSRC`). A voice's `rel` can be called again with an earlier time to cut it short.

### Keys and scenes
- Each scene (`SCENES[name]()`, or `instScene(k)` when `scene` is a track number) returns 15 key definitions, index 0 at top left, made with `K(title, subtitle, colour, mode, actions)`. Actions are `down` (may return a release function), `tap`, and `hold` (600 ms). `b` marks how a key behaves (`held`, `switch` or `once`) and is drawn in its corner.
- Pads are numbered from the bottom row: definitions 10–14 are pads 0–4, and 5–9 are pads 5–9 (`padsOf`).
- Mouse, computer keyboard and M18 input all go through `press(i)`/`release(i)`; 15–17 are the plain buttons (`HW`).
- `drawKey` draws both the on-screen keys and the LCD images. The key's JSON spec is used for change detection and as the JPEG cache key.

### Rendering
Nothing redraws by itself. After changing `S`, call `touch()`, which sets `dirty` (keys) and `uiStale` (the rest of the page) and saves. `frame()` (requestAnimationFrame) handles the page, and skips the canvases when stopped and unchanged; `heartbeat()` also redraws dirty keys so the M18 updates while the tab is hidden.

### M18 over WebHID (`HID`)
- 1024-byte output reports: `CRT\0\0` plus a command. Images are 64×64 JPEGs sent as `BAT`, then data chunks, then `STP`. Image slots count from the bottom-left key but input codes count from the top-left (`HID.SLOT` maps between them).
- All normal output goes through the single `HID.pump()` loop: queue into `HID.cmds`, `HID.led` or `HID.want` instead of calling `sendReport`. `HID.want` keeps only the latest image per key.
- `HID.gen` increases on every connect or loss, so stale async work can tell it is out of date. The device is expected to drop off USB; reconnection is automatic and must not interrupt playback.

### Note editor (`ED`)
Edits the live event objects directly. Wrap changes in `edit(fn)` (drags end in `edDone(snap)`) so the editor's own undo and redo history stays correct.
