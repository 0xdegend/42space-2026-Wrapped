# 42 Wrapped: prototype brief

A year-in-review for 42 traders. Paste a wallet, a ticket prints while the year is read from 42's public data,
push the ticket into the terminal, the camera goes into the screen and the story plays. Modelled on the
structure of Abstract Wrapped (a cosy 3D room, one trigger, a move into a screen, a story, back out to a
playful room), set in 42's own world. It opens on a gate (a preloader drawn on the terminal's own screen)
where the visitor picks a language, English or Chinese, and sound on or off, while the room loads behind it.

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

## The two live props: Blitz and Agentic Mining
Added 14 Dec 2026 (Seyi: the room had nothing on Blitz and nothing on Agentic Mining; then, "animate them").
They stand in the only two free spots that a phone's frame shows as well as a wide screen's.

- **The Blitz race board**, on the window sill between the radio's antenna and the trophy (which moved 1.5 cm
  right to clear it). A cream toy frame, 35 x 30 cm, leaning back on two feet: BLITZ raised on a violet header
  beside three start lamps, a lane each for BTC, ETH and SOL with the official marks on the coins, a chequered
  post, 42's scrawl, and a WINS window.
  - It runs a race about every twelve seconds: ready, set, go on the lamps, the three coins roll down their rails
    (a lane is exactly one turn of a coin's rim, so a mark is upright at both ends), the first to the post
    wins, and they roll home.
  - **The race is 42's own.** The board runs 42's last finished race again: the winner is the token that won
    it, and the others trail by how far their price change was behind. 42 finishes one every 37 seconds, so a
    result is shown about three times, told a little differently each time (the lead changes on the way).
    Until the feed answers, or if it does not, the board runs races of its own and claims nothing.
  - **The WINS window** shows the visitor's own Blitz wins once their ticket has printed (the figures roll in
    like a counter's wheels), and goes back to dashes when the ticket goes home.
  - Under the pointer (or a finger) a race starts at once and is heard: two pips and a go, the roll, the
    coins against the post, a chime for the winner. Left alone it runs silent.
- **The Agentic Mining rig**, on the terminal, left of the mascot. A cream dock with a blade for each of 42's
  agents: a miniature Agentic Pass (the booth's own three, `public/art/pass-*.jpg`) rimmed with the light its
  art is drawn in, blue for Codex, red for Claude, silver for Grok, over five charge pips.
  - **The pips are 42's own numbers:** each agent's share of the Points empowered into its passes in the week
    now running, against the leader's five. On 14 Dec that was Codex 65,154, Claude 53,679, Grok 18,006: five
    pips, four, one. Without the feed each shows three.
  - It charges every nine and a half seconds: the pips fill one by one, each agent's rim flares as its last
    pip comes on, and a light crosses its pass. Under the pointer it charges again from empty and the three
    blades hop in turn.
  - The wall cards are still the visitor's own passes. The rig is the three agents, this week.
- **The chip.** Pointing at either (a tap, on a phone) puts up a chip with its name and what it is showing:
  "Blitz · ETH won the last race", "Agentic Mining · Codex is the most empowered this week". The second half
  is only there when the feed has answered and the board is showing that race.
- **How they are built.** `build_blitz` and `build_rig` in `blender/room.py`. Everything that holds still is
  baked (PROPS atlas). What moves or lights up is a `D_` part, dressed and run by `components/RoomLive.ts`:
  the coins (lit live, since a coin that travels cannot wear a bake, and hidden from the bake so they leave no
  shadow behind), the lamps, the counter's figures, the rims, the pass art and the pips. A light is made with
  `lit()`: it glows in a review still and is plain in the bake, so no glow is baked into what stands around
  it. The lamps' glow and the light that crosses a pass are added in the browser and named `L_`.
- **The feed.** `app/api/live` reads two public addresses of 42's, no key:
  `rest.ft.42.space/api/v1/token-races?status=finalised&limit=1` and
  `www.42.space/api/mining/points/summary` (`current.empoweredByAgent`). The server asks 42 at most once in
  15 seconds for the race and once in five minutes for the Empower figures, whatever the number of visitors,
  and the answer may sit in a shared cache for 15 seconds. The page asks every 40 seconds while it is in view.
- A visitor whose system asks for less motion gets both props still: the coins wait at the start and the rig
  holds its charge, until the pointer asks.

## The gate: what the site opens on
The first thing on screen is the terminal's screen itself, filling the view, in the dark. It is page markup
and CSS only (`components/Gate.tsx`, the `.gate` and `.lane` rules in `app/globals.css`), sent in the page's
HTML, so it paints before the room, its code or its 3D files have arrived. The room loads and draws behind it.

- **What is on it:** the title and a starting grid of three lanes, each with one of the booth's coins.
  - BTC rolls between **English** and **中文**. It starts on the visitor's language (a link's `?lang=`, then
    their last choice, then the browser's language).
  - ETH rolls between **sound on** and **off**. On a first visit it waits in the middle with a question mark:
    sound is asked for, never assumed, and nothing plays before the answer.
  - SOL rolls along the third lane as the booth loads, counted to 42 (not to 100). Loaded, it waits by the
    slot and the caption blinks "Insert coin to start"; a tap, or Enter or Space on it, sends it in. A tap
    before the booth is ready is kept: it goes in the moment the booth is.
- **Then:** the screen switches off like a tube (folds to a line, then a point), the dark lifts, and the camera
  pulls back out of the screen into the booth: the first look at the room is the reverse of the move into the
  story. The coins on the rack hop and the mascot waves. About 1.6 s from the tap to the booth.
- **The coins are the room's own**, rendered in Blender under the room's sun and sky:
  `LOOK=std blender -b --factory-startup --python blender/room.py -- coins blender/out/gate 96 640`, then
  `uv run --python 3.12 --no-project --with pillow python -I scripts/gate_art.py` writes `public/art/gate/`
  (three pictures of 12 kB and `coins.json`, where the face is in the picture). A coin is a solid of
  revolution, so as it rolls its picture does not change: the body is one still, and only the token's mark
  (the same official SVGs as the rack's coins) turns on its face, under a highlight that stays put.
- **Rolling without slipping:** the turn is the distance divided by the radius. The coin's size is chosen so a
  lane's length is whole turns (two on a wide screen, one on a phone) and the mark is upright at both ends;
  the numbers are beside `.lane` in `globals.css`. Work them out again if the coin's size changes.
- **Why pictures and not live 3D:** the gate has to be there before three.js is, and it has to stay smooth
  while the room's files are unpacked on the same thread. Everything that moves on it is a transform or an
  opacity, which the browser animates off that thread.
- **Load order** (`lib/boot.ts`): the room's two big files are fetched once, at low priority, as soon as the
  page's script runs, counted byte by byte for the third lane, and handed to the room's loaders as blob
  URLs. The room's code is asked for at the same moment. The gate's three sounds load first; the other
  thirty-three wait for the room's files. The lane reaches 42 when the room has drawn its first frames with
  the mascot in, so the pull-back never shows a half-built room.
- **Measured on a production build** (13 Dec 2026, headless Chrome, cold cache):

  | | first paint | gate answers a tap | booth ready |
  |---|---|---|---|
  | desktop, local | 0.13 s | 0.09 s | 1.1 s |
  | phone, fast 4G (9 Mbps), CPU 4x slower | 0.47 s | 0.75 s | 7.9 s |
  | phone, slow 4G (1.6 Mbps), CPU 4x slower | 0.81 s | 2.9 s | about 35 s (worked out from the file sizes: that run was stopped at 30 s) |

  The booth's time is its 5.9 MB room file; the gate does not change that, it fills it. `performance` marks
  `wrapped:gate` and `wrapped:ready` are left in for measuring again.
- **A return visit** shows the gate again (one tap: the choices are remembered) and reads the room from the
  browser's own copy. `next.config.ts` stamps the two files with a hash of their contents; `lib/boot.ts` asks
  for `/room/room.glb?v=<stamp>`, and a production server answers that exact address with a one-year
  `immutable` cache. A re-exported room gets a new stamp at the next build, so nothing stale is kept. Not in
  development, where the stamp is read once at start. The mesh decoder (`public/draco`) is asked for when the
  room's code runs, beside the room's download and not after it (`components/Room.tsx`).

  | return visit, booth ready | before | after |
  |---|---|---|
  | phone, fast 4G, CPU 4x slower | 1.55 s | 1.46 s |
  | phone, slow 4G, CPU 4x slower | 2.6 s | 1.7 s |

  A first visit on fast 4G went from 7.95 s to 7.8 s (the decoder no longer waits for the room).
- The choices are kept in cookies (`wrapped-lang`, `wrapped-sound`; `lib/prefs.ts`), not in the browser's
  storage, so the server draws the gate the way the visitor left it. In the booth the two buttons at the top
  right change them at any time.

## Languages: English and Chinese
Every word the app shows is in `lib/i18n.ts`, once in English and once in Chinese: the gate, the booth's form,
the ticket, the twelve screens, the share card, the post for X and the link preview. What 42 sends (market
titles, outcomes, names) is shown as sent.

- **The Chinese follows 42's own Chinese site** (points.42.space): 积分 for Points, 通行证 for the Agentic Pass,
  门票 for the ticket, 铸造 for minting, a space between Chinese and Latin letters or digits, full-width
  punctuation, no dashes. Product names stay as they are (42, Blitz, COMBO, WRAPPED).
- **Type:** Chinese display type is Smiley Sans (得意黑, SIL Open Font License), a narrow oblique that sits with
  Barlow Condensed Italic. It is cut down to the characters `lib/i18n.ts` uses (29 kB) by
  `uv run --python 3.12 --no-project --with fonttools --with brotli python -I scripts/zh_font.py`:
  **run it again after changing any Chinese copy.** It is `"Wrapped SC"` in `globals.css`, limited to Chinese
  characters, so an English visitor never downloads it. Running text uses the system's Chinese face.
- **The link carries the language:** a link shared from the Chinese site ends in `&lang=zh`, so its preview
  card (`/card/0x…?lang=zh`) and its title are Chinese and it opens on Chinese.
- **The sticky note** has a Chinese version, `public/art/note-zh.png` ("42space 年度回顾 来啦！", in Ma Shan
  Zheng, SIL Open Font License): `blender/tools/note.py --zh "一行|二行|三行"`.
- A Chinese name from 42 that is not in the cut-down face: the page falls back to the system's face, the card
  route to Noto Sans SC, fetched from Google Fonts by the image renderer.

## Pipeline
1. `LOOK=std blender -b --factory-startup --python blender/room.py -- still out.png hub 48 1280` review still
   (`hub`, `dock`, `wide`, and six long-lens views from the hub position: `mon` the terminal, `left` the
   desk left of it, `right` the desk right of the keyboard, `note` the sticky note, `sill` the Blitz board,
   `rig` the Agentic Mining rig). The Blender `hub` camera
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

- `components/Experience.tsx`: the flow (gate, opening, hub, printing, ready, inserting, docking, story,
  undocking, ejected, returning). A ticket that is out (printed, or back in the slot after the story) goes home to the printer on
  Esc, on the "Put ticket back" button (the only way on a touch screen), when the wallet field is emptied, and
  before another wallet prints, so every wallet gets the whole print-and-slot sequence. Inside the story, Esc
  leaves the story first.
- `components/Room.tsx`: the baked scene, camera rig, ticket, toys, mascot, DOM anchors.
- `components/RoomLive.ts`: the Blitz board's race and the mining rig's lights (above). `lib/live.ts` +
  `app/api/live`: what they show, from 42's public feeds.
- **No SVG on a 3D part.** The coins on the rack and on the Blitz board wear `public/art/coin-*.png` (512 px,
  rendered from the SVGs of the same name, which the gate and the story still use on the page). Safari's
  engine, which every iPhone browser runs on, draws an SVG into a texture at the size the page last showed it:
  the logo landed thumbnail-sized in a corner of the texture and the coins looked blank (found on an iPhone,
  14 Dec 2026; Chrome was fine). Render the PNGs again if a logo changes.
- `components/Story.tsx`: the screens on the glass. `app/globals.css` holds all styling.
- `components/Gate.tsx`: the gate (above). `components/Lang.tsx`: the visitor's language, for everything under
  the stage. `lib/i18n.ts`: the words. `lib/boot.ts`: the room's downloads. `lib/prefs.ts`: the two cookies.
- `lib/card.ts`: what the share card says about a wallet (three facts, the badges, the top markets, one short
  line of the rest). The summary screen and the image X shows both read it, so they always agree.
- `app/card/[address]/route.tsx`: that image, 1200 x 630 (`/card/0x…`; anything else, `/card/default` included,
  gets the invitation card). `app/page.tsx` points a shared link's preview tags at it. Not under `/api`: preview
  crawlers obey robots rules that often shut `/api` out. It uses `sharp` when it is installed (it ships with
  Next) to thumbnail 42's pictures and send a JPEG of about 230 kB; without it the card is a 1.1 MB PNG.
- `lib/wrapped.ts` + `app/api/wrapped/[address]`: one wallet's year from 42's public API (server side: their
  API sends no CORS headers). `app/api/img` passes 42's pictures on, made small (Data notes): the room needs
  them from this site's own address to use them as WebGL textures.
- `lib/sfx.ts`: the sound. Everything that moves has a recorded effect (36 takes in `public/sfx`, 320 kB,
  made with ElevenLabs' sound-effects model by `scripts/sfx_el.py`, which trims and levels them and writes
  `lib/sfx-data.ts`; raw downloads are kept in `scripts/el-raw` so a re-run costs nothing; the key is read
  from the 42 film's `.env` at run time and never copied). The printer, the ticket, the slot, the camera
  move, the screen, the keys, and each prop under the pointer (standees, coins, trophy, cards, radio,
  antenna, lamp, Binance block, tumbler, cap, note, mascot). The story's interface tones stay synthesised,
  and so do the two live props' lights (the Blitz board's start pips and winner's chime, the rig's charge);
  what is physical there is recorded (a coin against the post, a blade hopping).
  The mix is measured, not yet judged by ear: effects sit 3.5 to 10 dB under the music; `LEVEL` in
  `lib/sfx.ts` moves them all. The music is 42's own soundtrack, "Intelligence Unleashed"
  (`public/audio/42-intelligence-unleashed.mp3`, 2:40, taken from
  `www.42.space/sound/mining/42-intelligence-unleashed-a.mp3`, the loop their site plays on its mining pages).
  It streams through an audio element at the level 42 uses (0.22), loops, goes quiet when the tab is hidden,
  and the sound switch mutes it with the effects. Nothing sounds until the visitor has chosen sound at the
  gate; the choice is remembered (a cookie), and on a later visit the music starts on the first click or key
  press, since a browser will not play before one.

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

## The maker's credit and the tip
Added 14 Dec 2026 (Seyi: "created by @0xdegend with the link to my Twitter on the scene and at the back of the
Wrapped, and a tip the creator feature"). One file holds who and where: `lib/creator.ts`.

- **The maker's plate.** The terminal's chin has had a blank plate since the first bake (`S_plate`, 12 x 2.6 cm).
  It now reads BUILT BY @0xdegend: the lettering is drawn in the browser on a clear sheet over the baked plate
  (`makerLettering` in `components/Room.tsx`), so the model and its bake are untouched. From the seat the plate is
  about 48 px wide on a laptop and 30 px on a phone, so it is a detail, not the reading: pointing at it brings up
  a chip, "Created by @0xdegend", and a click opens his X profile. A finger gets the chip first (it stays 3.5 s)
  and the chip is the link.
- **In the wallet panel**, beside "Nothing to connect or sign": "Created by @0xdegend", a plain link. This is the
  one a phone visitor reads.
- **On the last screen** ("Part of something bigger"), under the numbers: the same credit, and "Tip the creator".
- **The tip** opens a panel over the last screen: the QR code of the bare address, one line that says who the tip
  goes to, the address whole on one line (as a wallet shows it; one click selects all of it), and Copy address.
  Nothing else: Seyi had the address set plainly, not in groups, and the small print taken out (a warning about
  lookalike addresses and a line on networks). The visitor sends from their own wallet. The page does not connect
  to a wallet and asks for no signature, which keeps the wallet panel's promise true. The address is a plain
  account (no contract code on BNB Chain, Ethereum or Base when checked), so any EVM network reaches it; the panel
  does not say so. The panel sits over the glass's scan lines so that nothing crosses the code. The address fits
  on one line from a 360 px phone (11 px type) up; a narrower screen breaks it into two even lines.
- **The QR code** is a file, `public/art/tip-qr.svg`, made by `scripts/tip_qr.py` from the address in
  `lib/creator.ts` (no packages; run it again if the address changes). Checked two ways: its modules match the
  `qrcode` package's for all eight masks, and the code decodes to the address from screenshots of the panel on
  desktop and phone.
- **The switch: the tip is put away for now** (Seyi, 14 Dec 2026, before showing the site to the 42 team: "remove
  the tip the creator button at the back for now"). The button and the panel are not on the page; the credit
  stays. Everything above about the tip is still in the code: `NEXT_PUBLIC_TIP=on` in the environment when the
  app is built (Vercel's settings, or `.env.local`) brings it back.
- **Keyboard.** A link or button on a screen now answers Enter and Space itself (before, Enter anywhere meant
  NEXT). In the tip panel Tab moves between its two buttons and Esc closes the panel, not the story.
- Chinese: 作者：@0xdegend, 打赏作者.

## Data notes
- **42's pictures** (market art, pass art, avatars) are fetched by the server through `lib/picture.ts`, for
  `app/api/img` and the share card. 42 keeps them behind Amazon's CDN, and the place that answers depends on the
  resolver of the network the server is on. On 14 Dec 2026 the place a Nigerian network was sent to could not be
  reached at all, while every other answered in a second (the live site, on Vercel, was untouched; the dev server
  showed broken pictures). So a picture is asked for the plain way first, for five seconds, and then at the
  addresses a second resolver (1.1.1.1, 9.9.9.9) gives for the same host; a host that needed that is asked that
  way first for five minutes. In the story a picture that still does not arrive leaves the plain tile (`Art`,
  `Tile` in `components/Story.tsx`), never the browser's broken-picture mark.
- **42's pictures are sent small** (14 Dec 2026; Seyi: cache the pictures, not the numbers). 42 keeps them as it
  got them: market art as PNGs of up to 2.7 MB, each pass as a 600 x 900 PNG of about 650 kB, and the story shows
  them as thumbnails, tiles and cards. `app/api/img?u=<address>&w=<width>` now sends the picture no wider than
  `w` as WebP (`shrink` in `lib/picture.ts`, with the `sharp` that ships with Next; the widths are a short list,
  `WIDTHS`). The story asks for market art and avatars at 384 and for passes at 640, the width the room asks for
  its wall cards, so the two are one place in the caches. For the wallet 0x2946 a first visit took 4.7 MB of
  42's pictures and now takes 0.28 MB (7 pictures, measured in Chrome with its cache on). Without `w`, or with a
  width that is not on the list, the picture goes on as 42 sent it; so does a vector, an animation, or anything
  `sharp` cannot make smaller. A picture is taken in whole before it is made smaller, so one cut short on the way
  is an error (and the story's plain tile), never half a picture.
- **How long a picture is kept.** A picture 42 uploaded has a name used once (a timestamp and a random tail), so a
  browser and Vercel's network keep it for a year. A pass's picture is an address by token, which 42 could
  redraw: a day, then the old copy is shown while a new one is fetched. The numbers are not kept any longer than
  before (ten minutes in the server's memory, five in the browser): his call.
- Tried and taken back: marking the story's pictures `crossOrigin` so the page and the room would share one
  download. With the browser's cache on they already do (the second request moves no bytes), and sharing one
  picture between the page and a texture is how Safari lost the coins' logos.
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
Added 13 Dec 2026: the gate (`09`), the gate on a phone in Chinese (`10`), the coin going in and the pull-back
frame by frame (`11`), the twelve screens in Chinese (`12`) and the Chinese share card (`13`). The capture in
`05` was made before the gate and starts in the booth.

Added 14 Dec 2026: the maker's plate with its chip, the credit in the wallet panel, the last screen and the tip
panel on desktop and on a phone in both languages (`14`).

Added 14 Dec 2026, later: the Blitz board and the Agentic Mining rig in the booth, on desktop and on a phone,
with a race frame by frame, the rig charging, the wins counter and both chips (`15`).

Checking without ears or eyes on the page (development only): `window.__wrappedSfx` lists the sounds played,
in order; `window.__wrappedFilm` is the window film's video element (the loop point is at 12.77 s);
`window.__wrappedLive` is the two live props (`.blitz.poke(performance.now() / 1000)` starts a race,
`.rig.poke(...)` a charge).

## Not done yet
The two live props (14 Dec 2026): their sounds have not been judged by ear, and `/api/live` has not been
checked on the deployed site. The coins' logos have been checked in Safari's engine on a Mac, not yet again on
the iPhone that showed them missing.
A read of the Chinese by a native speaker (now also the credit, the tip panel and the two props' chips). The tip's copy button and QR
code have not been tried in the Binance Wallet browser or scanned with a real phone. A smaller room file for phones (the 5.9 MB file is what a phone
waits for at the gate: about 8 s on fast 4G). The terminal on the share card still wears the English sticky
note in the Chinese card. The gate has not been tried on a real phone or in the Binance Wallet browser.
Phone performance pass (KTX2 textures), 3D props inside the story screens, a first-visit hint, analytics, the
Vercel project, and a wider set for 21:9 monitors (past about 2.1:1 the frame runs off the left end of the
window backdrop). The share card has not been seen in a real X post yet: that needs a public address (check it
with a post from a test account once the site is deployed).
