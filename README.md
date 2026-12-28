# M18 Live Looper

A four-track live looper (drums, bass, synth, orchestra) for the VSD Stream Dock M18. It is one HTML file with nothing to install.

## Run it

1. Download `m18-looper.html` and open it in Chrome or Edge on a computer.
2. Quit VSD Craft, because only one program can use the M18 at a time.
3. Click **Connect M18** and pick the device.

No M18? The on-screen keys and the computer keyboard do the same things. Click **How to use** in the app for the full guide.

Songs save in the browser. Click **Song file** to save a copy to disk, including your samples, or to open one.

## Develop

There is no build step. Edit `m18-looper.html` and reload the page.

With Node 18 or later, run the tests from this folder:

```bash
node --test
```

They run the page's script against stand-ins for the browser, so check sound, layout, MIDI and the M18 by hand. See `CLAUDE.md` for how the code is organised.
