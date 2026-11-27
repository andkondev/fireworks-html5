# Fireworks: HTML5 port

A browser port of **Fireworks!** by JGOware (the Andkon Arcade edition) that
needs no Flash and no Ruffle. It plays the same as the original: Auto Show,
Manual Show, Quick Launch, seven firework types, five backdrops, and the
original art and sounds.

- **Play the original page:** <https://andkon.com/arcade/other/fireworks/>
- **Player report on Reddit:** <https://www.reddit.com/r/andkon/comments/1y6abpr/help/>
- **Ruffle bug:** [ruffle-rs/ruffle#24112](https://github.com/ruffle-rs/ruffle/issues/24112)

## The problem

After its preloader, the SWF draws about 65,700 sprite frames in one go
(60 rotations × 60 fade frames of every comet streak, plus sparks and rocket
trails). Flash Player does that on the CPU in under a second. Ruffle runs each
`BitmapData.draw()` on the GPU and reads it back, so it takes minutes. In a
web page Ruffle stops the script first, and the screen stays black.

## The fix

The game logic is ported to an HTML5 canvas, routine by routine. Colour and
fade frames are built once with `ImageData`, and rotation is applied when each
sprite is drawn, so it starts immediately. The show steps at the original
35 fps, so trails and smoke look the same.

Changes from the SWF:

- Quick Launch shows your score and a best score saved in the browser,
  replacing the MochiAds leaderboard (shut down in 2014).
- No site lock.
- Scales to small screens and works with touch.

## Run it

Serve the folder and open it in a browser:

```
python -m http.server 8791 --bind 127.0.0.1
```

Then open <http://127.0.0.1:8791/>. To put it on andkon.com, upload
`index.html`, `game.js` and `assets/` to `/arcade/other/fireworks/html5/`.
`deploy/index.php` embeds it on the game page and keeps the SWF as a fallback.

## Credits

Original game, art and sounds by JGOware, made for Andkon Arcade. The assets
were extracted from the original `fireworks.swf`.
