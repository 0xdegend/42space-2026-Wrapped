# 42 Wrapped: prototype brief

A year-in-review for 42 traders. Paste a wallet, a ticket prints while the year is read from 42's public data,
push the ticket into the terminal, the camera goes into the screen and the story plays. Modelled on the
structure of Abstract Wrapped (a cosy 3D room, one trigger, a move into a screen, a story, back out to a
playful room), set in 42's own world.

## The room: "Box 42"
A private booth in 42's grandstand at golden hour. Built and lit in Blender (`blender/room.py`), baked, and
shown unlit in the browser, so the page displays the Cycles render live.

- **Lens:** 50 mm on a 36 mm sensor, camera at screen height. On a phone the frame is recomposed on 1.58 m
  of desk, from the printer's far end to the tumbler's handle, so the printer, the Binance things, the
  terminal and its slot are all in it (`hubPose` in `components/Room.tsx`).
- **Light:** warm low sun from front-left through an off-screen paned window (a gobo), cool violet sky fill,
  the track glowing behind. View transform Standard, so brand colours stay saturated.
- **Palette:** 42's own (see `../42space-brand/BRAND.md`): lavender plastics, the terminal the most saturated
  object, gold ticket, magenta neon, aubergine screen.
- **Rules:** every edge bevelled, chunky toy proportions, nothing metallic (a bake cannot hold a mirror),
  movers only make small physical moves (wobble, hop, swing) because their lighting is baked.
- **42's assets in the room:** the brand loop plays in the window; Codex, Claude and Grok are die-cut acrylic
  standees from 42's own cut-outs; the wall cards are real Agentic Pass art and swap to the visitor's own
  passes; the neon and the on-screen mark are the official scrawl's centreline; coins carry the official marks.
- **Binance in the room** (Binance Wallet is 42's partner for Agentic Mining; added 12 Dec 2026, the aim being
  a desk a Binance supporter would recognise as their own). Three things, all on the desk:
  - **the Binance Wallet block**, between the printer and the terminal (in frame on a phone too; the ticket
    flies over it on its way to the slot). It carries the lockup of Binance Wallet's own avatar: the diamond
    over WALLET, yellow #F0B90B on black #0B0E11.
  - **the yellow tumbler** from Binance's 2025 New Year gift box (ribbed body, big handle, lid and straw,
    BINANCE in black round the foot), on the right end of the keyboard mat.
  - **the black cap with the yellow mark** (anniversary boxes; most of the people in the unboxing videos wear
    one), at the front of the desk by the printer.
  The merchandise was chosen from six unboxing videos (2023 to 2026; list in the memory note). Every mark and
  letter is the official vector outline raised as a solid (`raised`, `svg_polys`, `fit`, `wrap` in `room.py`,
  from `blender/tex/binance-mark.svg` and `binance-wallet-logo.svg`), bent onto the cap and the tumbler by
  `wrap`: never redraw or respace them. These are `D_bn_` parts, lit live in the browser like the mascot
  (the bake's orange sun turns brand yellow to tan); the last letter of a part's name is its material (k
  black plastic, f black fabric, y yellow, w white). They stay visible to the bake, so their shadows are in
  the room. The printed ticket carries the lockup too, in the ticket's ink (`lib/binance-wallet.ts`).
- **The sticky note** on the monitor's right bezel: "It's time for 42space Wrapped!". The paper is baked; the
  writing is a clear sheet over it, textured in the browser from `public/art/note.png`, so the words are sharp
  and can change without a bake: `uv run --no-project --with pillow python -I blender/tools/note.py
  "line one|line two|line three"`. The hand is Caveat Brush (SIL Open Font License, `blender/tex/fonts/`).
  Under the pointer it lifts on its glued strip and falls back; it stays in frame, large, beside the docked
  screen.
- **The film in the window** is 42's 15-second brand film made into a true loop by `scripts/track_loop.py`
  (the source is one shot whose camera drifts and whose last frame is nowhere near its first): the drift is
  measured and removed, and the last two seconds morph into the first two, so nothing jumps and the crowd in
  the foreground does not double. Run it again if 42 sends a new film.

## Pipeline
1. `LOOK=std blender -b --factory-startup --python blender/room.py -- still out.png hub 48 1280` review still
   (`hub`, `dock`, `wide`, and four long-lens views from the hub position: `mon` the terminal, `left` the
   desk left of it, `right` the desk right of the keyboard, `note` the sticky note). The Blender `hub` camera
   is a fixed 50 mm and is tighter than any frame the app shows. Review the hero object from `mon` and `dock`
   before every bake, not only the wide hub shot.
2. `LOOK=std blender -b --factory-startup --python blender/room.py -- bake blender/out/final 64 1.0`
   bakes four atlases (ROOM, HERO, PROPS at 4096 and SHELL at 3072; about 16 minutes on the M4 Pro) and writes
   `room.glb` (Draco) + `room.json` (anchors in three.js space).
3. Copy `room.glb` and `room.json` into `public/room/`.

`LOOK=std blender -b --factory-startup --python blender/room.py -- cutout blender/out/card/terminal.png terminal 160 1500 "1.85,-3.2,1.55"`
(and `... cutout blender/out/card/trophy.png trophy 160 1100`) renders one prop on a clear background, lit by the
room, for the share card. The terminal's screen is on in these: the 42 scrawl glows on the glass.

Changed one prop only? `REUSE=ROOM,HERO` in front of the bake command keeps the atlases already in the output
folder and bakes the rest (about 6 minutes for PROPS). Each bake saves its unwrap beside the image
(`uv_<atlas>.npz`) and a reused atlas gets that unwrap back: Blender's smart unwrap does not repeat itself
exactly, and an atlas reused with a fresh unwrap once left the trophy's plate black. An atlas with no saved
unwrap, or whose meshes changed, is baked again whatever `REUSE` says. Any new object that casts a shadow
changes ROOM, so when in doubt bake everything.

**The monitor shell** (`monitor_shell` in `room.py`) is one loft of rounded-rectangle rings: back, round the
front edge, across the bezel, down two drafted steps to the glass. No booleans, no bevel modifier. Its whole
front unwraps as one island by straight front projection, into its own atlas (SHELL), so there are no seams
where the docked camera looks and the texture holds up when the frame fills the screen. Keep at least 5 cm of
bezel round the recess (an assert guards the top). The glass is larger than the opening and sits behind it.

Faces that no camera pose can ever face are dropped before the unwrap (`EYES` in `room.py`: the hub on wide
and tall screens, docked near and far). Add a pose to that list if the app's camera ever goes somewhere new,
or the model will show holes there. The first cut of this used a rough "facing down or away" rule and removed
the inside walls of the screen recess, which the docked camera looks straight at. The dropped faces stay in
the scene as `X_dead_*` objects (not baked, not exported), so they still block and bounce light.

The standee art is made by `blender/tools/diecut.py` (official cut-out + a hairline off-white keyline; it
prints each image's aspect, which `build_standees` needs). The mascot's materials are told apart by what they
do (emissive = eyes and reactor, transmission = eye lens), because the compressed model renames them.

Bake gotchas met so far: a mesh whose normals face inward bakes black (the trophy's lathe needed
`use_normal_flip`); a bake per object is far too slow (bake one joined copy per atlas); keep one UV layer
per mesh or the exporter splits the material.

Naming in the model: `S_` static, `M_` mover root, `K_` keyboard key, `D_` dynamic (dressed in the browser),
`X_` Blender-only (gobo, backdrop still, mascot shadow stand-in).

## The app
Next 16, React 19, three + react-three-fiber. `npm run dev` serves it on port 3400.

- `components/Experience.tsx`: the flow (hub, printing, ready, inserting, docking, story, undocking, ejected,
  returning). A ticket that is out (printed, or back in the slot after the story) goes home to the printer on
  Esc, on the "Put ticket back" button (the only way on a touch screen), when the wallet field is emptied, and
  before another wallet prints, so every wallet gets the whole print-and-slot sequence. Inside the story, Esc
  leaves the story first.
- `components/Room.tsx`: the baked scene, camera rig, ticket, toys, mascot, DOM anchors.
- `components/Story.tsx`: the screens on the glass. `app/globals.css` holds all styling.
- `lib/card.ts`: what the share card says about a wallet (three facts, the badges, the top markets, one short
  line of the rest). The summary screen and the image X shows both read it, so they always agree.
- `app/card/[address]/route.tsx`: that image, 1200 x 630 (`/card/0x…`; anything else, `/card/default` included,
  gets the invitation card). `app/page.tsx` points a shared link's preview tags at it. Not under `/api`: preview
  crawlers obey robots rules that often shut `/api` out. It uses `sharp` when it is installed (it ships with
  Next) to thumbnail 42's pictures and send a JPEG of about 230 kB; without it the card is a 1.1 MB PNG.
- `lib/wrapped.ts` + `app/api/wrapped/[address]`: one wallet's year from 42's public API (server side: their
  API sends no CORS headers). `app/api/img` proxies 42's images for WebGL textures.
- `lib/sfx.ts`: the sound. Everything that moves has a recorded effect (36 takes in `public/sfx`, 320 kB,
  made with ElevenLabs' sound-effects model by `scripts/sfx_el.py`, which trims and levels them and writes
  `lib/sfx-data.ts`; raw downloads are kept in `scripts/el-raw` so a re-run costs nothing; the key is read
  from the 42 film's `.env` at run time and never copied). The printer, the ticket, the slot, the camera
  move, the screen, the keys, and each prop under the pointer (standees, coins, trophy, cards, radio,
  antenna, lamp, Binance block, tumbler, cap, note, mascot). The story's interface tones stay synthesised.
  The mix is measured, not yet judged by ear: effects sit 3.5 to 10 dB under the music; `LEVEL` in
  `lib/sfx.ts` moves them all. The music is 42's own soundtrack, "Intelligence Unleashed"
  (`public/audio/42-intelligence-unleashed.mp3`, 2:40, taken from
  `www.42.space/sound/mining/42-intelligence-unleashed-a.mp3`, the loop their site plays on its mining pages).
  It streams through an audio element at the level 42 uses (0.22), starts on the first click or key press,
  loops, goes quiet when the tab is hidden, and the sound switch mutes it with the effects (the choice is
  remembered in the browser).

## The share card
Modelled on Abstract Wrapped's card: the name over the title, three facts on the left with the wallet's badges,
the top markets on the right, and two props from the room in the corners. Ours is 42's lavender paper with rays
and golden-hour blooms; the props are the terminal (screen on) and the trophy, rendered in Blender.

- **Still art:** `scripts/card_art.py` makes `public/art/card/` (paper, the two props with their shadows, and
  `wide.jpg`, the backdrop of the image route) from the cut-outs in `blender/out/card/`.
- **On the terminal** the summary screen is the same card, built in the page (`.poster` in `globals.css`): every
  length inside it is a multiple of `--u`, one 1200th of its width, so its numbers are the image route's pixels.
  On a tall screen it stands up as one column with the terminal beside the numbers. Under it: Share on X,
  Copy link, Save card (downloads the image).
- **Badges** are 42's own art (`public/art/badges/<code>.webp` and `.png`, from `www.42.space/achievements/`:
  seven volume badges, three Daily Blitz podiums, eight COMBO crests). A COMBO crest carries its length ("3x");
  a badge won more than once carries its count. On the dark screens they stand side by side; on the paper each
  sits in a dark chip, because the art is painted for 42's night palette.
- **Speed:** the first image for a wallet takes as long as reading its year (8 to 12 s for a busy wallet), then
  0.2 s from memory. The story asks for it as it opens, so it is made before anyone posts the link. In
  production the response's cache headers let the CDN hold it; a shared store would make that survive restarts.

## Data notes
- Year rank, volume, trades, result: `market-data/leaderboard?from&to&sort_by&user`.
- Closed positions come 50 a page whatever limit is asked; capped at 120 pages (6,000 positions).
- Wallets with more than 6,000 feed events skip active days and favourites-by-trades (`partial: true`).
- **A year's net loss is not shown** (Seyi, 12 Dec 2026, replacing the 10 Dec rule: most traders end the year
  down). The result screen and the card's third fact show the profit only when it is a profit; otherwise they
  show the wallet's 42 Points and its place on the Points board (`inProfit`, `hasPoints` in `lib/card.ts`).
  When Points get that screen, the stats screen's third line becomes the days traded. The best and toughest
  call screen still shows one losing call.

## Preview
`docs/preview/`: the hub, the printed ticket, all 12 screens, the phone layout, the docked screen, a 48 s
capture of the whole flow (`05-flow.mp4`, no sound: the pointer passes over the cap, the block, the note and
the tumbler, a ticket prints and plays, and Esc sends it back to the printer), and the share card for a wallet
(`07`) and for the bare site (`08`). All taken from the running app with wallet 0x2946 on 12 Dec 2026.

Checking without ears or eyes on the page (development only): `window.__wrappedSfx` lists the sounds played,
in order; `window.__wrappedFilm` is the window film's video element (the loop point is at 12.77 s).

## Not done yet
Phone performance pass (KTX2 textures), 3D props inside the story screens, a first-visit hint, analytics, the
Vercel project, and a wider set for 21:9 monitors (past about 2.1:1 the frame runs off the left end of the
window backdrop). The share card has not been seen in a real X post yet: that needs a public address (check it
with a post from a test account once the site is deployed).
