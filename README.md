# M18 Live Looper

A standalone web app that turns the [VSD Stream Dock M18](https://www.vsdinside.com/products/vsd-stream-dock-m18) into a live looper and sequencer. Its 15 LCD keys become drum pads, in-key note pads, a mixer and performance effects, with labels that change to match.

The whole app is one HTML file. There is nothing to install, it makes no network requests, and it works without the M18 too.

<img width="513" height="380" alt="image" src="https://github.com/user-attachments/assets/8b5ba237-a932-4590-8ad5-f5897bb53e17" />

## Features

- **Four looping tracks:** drums, bass, synth and orchestra. Each recorded pass becomes a layer you can undo and redo.
- **Built-in sounds:** 10 drum kits, 10 basses, 20 synths and 20 orchestral instruments, all synthesised in the browser.
- **Four patterns (A–D)** that switch on the next bar.
- **Note editor:** add, move, resize and copy notes, or fix their timing, while the music plays.
- **Always in key:** notes are stored as scale degrees, so changing the key or scale transposes what you've already recorded.
- **Chord progressions:** play chords automatically, or have your loops follow the changes.
- **Performance effects:** filters, echo, stutters, risers and drops.
- **Your own samples:** use audio files as drum hits, instruments or loops stretched to your tempo.
- **MIDI clock:** follow the tempo, start and stop of other gear.
- **Capture:** record the output to a `.webm` audio file.

## Get started

You need Chrome or Edge on a computer. The M18 connects through WebHID, which many other browsers don't support.

1. Download `m18-looper.html` and open it.
2. Quit VSD Craft, because only one program can use the M18 at a time.
3. Click **Connect M18** and pick the device. It may be called "HOTSPOTEKUSB HID DEMO".

The first time you open it, a start card offers to play a demo, record a beat or connect the M18. To hear the finished example later, click **Load demo**. It replaces your current patterns, and asks first.

### Record your first loop

1. On the Mix scene, press **DRUMS**.
2. Press **Record**, the middle button under the keys. You get one bar of count-in clicks.
3. Play the pads. The loop goes round and keeps adding what you play.
4. Press **Record** again to stop recording. The loop carries on.
5. Press **Mix**, choose **BASS**, and record on top.

Or click **Record drums** in the empty loop on the right, which does the first two steps for you.

Click **How to use** in the app for the full guide.

## Controls

The on-screen keys and the computer keyboard do the same things as the M18. Each on-screen key shows its keyboard letter.

| M18 | Keyboard |
| --- | --- |
| Top row of keys | <kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> |
| Middle row of keys | <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> |
| Bottom row of keys | <kbd>Z</kbd> <kbd>X</kbd> <kbd>C</kbd> <kbd>V</kbd> <kbd>B</kbd> |
| Mix, Record and Play buttons | <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> (<kbd>Space</kbd> also plays and stops) |

The keys change with the scene you're in:

| Scene | Use it to | Open it from Mix |
| --- | --- | --- |
| Mix | Open instruments, mute tracks, switch and copy patterns | Press the **Mix** button from any scene |
| Drums, Bass, Synth, Orchestra | Play, record and choose sounds | Press the instrument |
| FX | Filter, echo, stutter or drop the beat, and set track levels | Press **FX** |
| Audio loops | Start and stop your own audio loops in time | Press **MORE**, then **AUDIO**, or hold **FX** |
| Setup | Set loop lengths, key, scale, quantize, swing and tempo | Press **MORE**, then **SETUP**, or hold **MORE** |
| Chords | Build a chord progression for the current pattern | Press **MORE**, then **CHORDS** |

## Saving

Songs and samples save by themselves in your browser, on that computer only. Clearing the browser's site data deletes them, so click **Song file** to save a `.m18song` copy to disk, samples included. Open that file to get the song back, here or on another computer.

## Troubleshooting

- **The M18 won't connect:** quit VSD Craft, unplug the M18, plug it back in, then click **Connect M18**.
- **The M18 drops out:** the app reconnects by itself and your loops keep playing. If it keeps happening, try another USB data cable or port.
- **No sound:** click anywhere on the page once, then check that the track isn't muted.
- **Sound arrives late:** use wired headphones or speakers, because Bluetooth adds a delay.
- **Recorded notes land late or early:** click **Audio and sync**, then **Set by tapping**, and tap along with the click.

## Develop

There is no build step and there are no dependencies. Edit `m18-looper.html` and reload the page.

With Node 18 or later, run the tests from this folder:

```bash
node --test
```

They run the page's script against stand-ins for the browser, so check sound, layout, MIDI and the M18 by hand. See [CLAUDE.md](CLAUDE.md) for how the code is organised.
