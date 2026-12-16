<p align="center">
  <a href="https://www.42space-wrapped.xyz"><img src="docs/readme/og-card.jpg" alt="42 Wrapped 2026: the invitation card, with the booth's terminal and trophy in its corners" width="100%"></a>
</p>

<h1 align="center">42space Wrapped 2026</h1>

<p align="center">
  <b>Your year on 42, printed on a ticket.</b><br>
  <a href="https://www.42space-wrapped.xyz">www.42space-wrapped.xyz</a> · English and 中文 · built by <a href="https://x.com/0xdegend">@0xdegend</a>
</p>

---

Every market on 42 is a question, and every trade is an answer. By December a trader has given hundreds of them.
**42space Wrapped** plays them back.

Paste a wallet and a ticket prints. Push it into the terminal and the camera follows it through the glass into
your year: the day you first traded, the questions you answered, your Blitz wins, your best call, your Points, your
Agentic Passes. Then you step back out into the booth with a card to share.

Nothing to connect, nothing to sign. Everything is read from 42's public data.

## The idea: a booth called Box 42

Most year-in-review apps scroll. This one is a place.

**Box 42** is a private booth in 42's grandstand at golden hour. Out of the window, 42's own brand film plays as the
view. On the desk sit the things a 42 trader would keep:

- a ticket printer and a terminal,
- a trophy and a coin rack with BTC, ETH and SOL,
- Codex, Claude and Grok as acrylic standees,
- a Blitz race board and an Agentic Mining rig, both running on 42's live data,
- a Binance Wallet block, the yellow tumbler and the black cap (Binance Wallet is 42's partner for Agentic Mining).

The whole visit turns on one physical action: a ticket goes into a slot.

<table>
  <tr>
    <td width="50%"><img src="docs/readme/visit-1-gate.jpg" alt="The gate: three coin lanes on the terminal's screen"><br><sub><b>The gate.</b> The booth's own coins pick the language and the sound. Insert the third to start.</sub></td>
    <td width="50%"><img src="docs/readme/visit-2-booth.jpg" alt="The booth, Box 42, with the wallet panel"><br><sub><b>The booth.</b> The camera pulls back out of the screen into Box 42.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/readme/visit-3-ticket.jpg" alt="A printed ticket waiting on the printer"><br><sub><b>The ticket.</b> Paste a wallet. A ticket prints while the year is read.</sub></td>
    <td><img src="docs/readme/visit-4-screen.jpg" alt="The camera docked on the terminal, the story's first screen"><br><sub><b>The screen.</b> Push the ticket into the slot and the camera docks on the glass.</sub></td>
  </tr>
</table>

## Twelve screens

![The twelve story screens](docs/readme/story-screens.jpg)

1. **The title**, with the trader's name.
2. **The first trade**: the date, and how long ago it was.
3. **Questions answered.** Every market on 42 is a question.
4. **The top three markets**, the ones they kept coming back to.
5. **Trading volume**, and its place among everyone who traded on 42 this year.
6. **Blitz**: wins, races, best streak and rank.
7. **The best call and the toughest call.**
8. **The result**, shown only when the year is a profit. Otherwise, the Points the year earned: the wallet's own
   plus everything held in its Agentic Passes.
9. **You put in the laps**: trades, badges, and Points or days traded.
10. **In your box**: the trader's Agentic Passes, as cards.
11. **The card**: share on X, copy the link, save the image.
12. **Part of something bigger**: all of 42's year in four numbers.

A year that ended down is never printed as a loss. On 42 the Points are what the trading earned, so they take the
result's place.

## The souvenir: a card for every wallet

<p align="center"><img src="docs/readme/share-card.jpg" alt="The share card for a wallet" width="80%"></p>

Every wallet gets its own link preview. `/card/0x…` is a 1200 × 630 image with the trader's name, three facts, their
42 badges and their top markets. It says the same as the summary screen, because both read one file
([`lib/card.ts`](lib/card.ts)). The bare site gets the invitation card at the top of this page, and a link shared
from the Chinese site gets a Chinese card.

The terminal and the trophy in the corners are not drawings. Blender rendered them out of the booth, lit by its sun.

<p align="center"><img src="docs/readme/card-props.jpg" alt="The terminal and the trophy, rendered by Blender for the card" width="60%"></p>

## Backstage: building Box 42 in Blender

The room is one Python file, [`blender/room.py`](blender/room.py), about 1,700 lines. Nothing in it was modelled by
hand. Every object, material, light and camera is code, so the whole room can be rebuilt, baked and exported from
the command line.

![Box 42 as Cycles renders it](docs/readme/blender-booth.jpg)

**The look was written down before anything was built:**

- **Lens.** 50 mm on a 36 mm sensor, the camera at screen height. On a phone the shot is recomposed on 1.58 m of
  desk, so the printer, the terminal and its slot all stay in frame.
- **Light.** A warm low sun from the front left, through an off-screen paned window that throws its bars across the
  wall. A cool violet sky as fill. The racetrack glowing behind.
- **Palette.** 42's own: lavender plastics, the terminal the most saturated thing in the room, a gold ticket,
  magenta neon, an aubergine screen.
- **Rules.** Every edge bevelled, toy proportions, nothing metallic (a bake cannot hold a reflection). Anything that
  moves makes only small physical moves, a wobble, a hop, a swing, because its light is baked.

### From first light to a furnished desk

Every change was judged in Cycles review stills from fixed camera views before anything was baked: the seat, the
docked screen, and long-lens views of each part of the desk.

<table>
  <tr>
    <td colspan="2"><img src="docs/readme/blender-progress.jpg" alt="The booth on 10 December and on 12 December"></td>
  </tr>
  <tr>
    <td width="50%"><sub><b>10 Dec, first light.</b> Room, window, terminal, standees, trophy.</sub></td>
    <td width="50%"><sub><b>12 Dec.</b> The Binance desk, the sticky note, the pass cards on the wall.</sub></td>
  </tr>
</table>

![Long-lens review stills: the printer and the Binance Wallet block, the tumbler and the standees, the sticky note](docs/readme/blender-closeups.jpg)

### The bake

Cycles bakes the light into four texture atlases: ROOM, HERO and PROPS at 4096 px, and SHELL, the terminal's front,
at 3072. The browser shows them unlit, so what you see on the page **is** the Cycles render, live, for the price of a
texture lookup. A full bake takes about 16 minutes on an M4 Pro and exports one Draco-compressed `room.glb`.

![The four baked atlases: ROOM, HERO, PROPS, SHELL](docs/readme/bake-atlases.jpg)

Only what has to move or change is lit in the browser: the ticket, the mascot, the coins, the live props' lights,
and Binance's yellow (the bake's orange sun would turn it tan).

**Craft notes**

- **The terminal's shell** is a single loft of rounded-rectangle rings: back, round the front edge, across the bezel,
  down two steps to the glass. No booleans. Its front unwraps as one island, so the docked camera sees no seams.
- **Faces no camera can ever see** are dropped before the unwrap (the `EYES` list), so the texture goes where the eye
  goes. They stay in the scene to block and bounce light.
- **Marks are never redrawn.** 42's scrawl, the BTC, ETH and SOL marks and Binance's are the official vectors, raised
  as solids and bent onto the cap and the tumbler.
- **The standees** are 42's own cut-outs, die-cut with a hairline keyline ([`blender/tools/diecut.py`](blender/tools/diecut.py)).
- **The sticky note's** paper is baked, but its writing is a clear sheet textured in the browser, so the words can
  change without a bake, in English or Chinese ([`blender/tools/note.py`](blender/tools/note.py)).

| Prefix | In the model |
|---|---|
| `S_` | static, baked |
| `M_` | a mover's root |
| `K_` | a keyboard key |
| `D_` | dynamic: dressed and lit in the browser |
| `X_` | Blender only: the window gobo, the backdrop still, shadow stand-ins |

**Lessons from the bake**

- A mesh whose normals face inward bakes black. The trophy's lathe needed its normals flipped.
- Baking object by object is far too slow. Bake one joined copy per atlas.
- Keep one UV layer per mesh, or the exporter splits the material.
- Save each atlas's unwrap. Blender's smart unwrap never repeats itself exactly, and a reused atlas on a fresh unwrap
  once turned the trophy's plate black.
- No SVG on a 3D part. Safari draws an SVG into a texture at the size the page last showed it, and the coins came
  out blank on iPhones. They wear PNGs now.

## The scenes that move

![The Blitz race board on the sill and the Agentic Mining rig on the terminal, in Blender](docs/readme/blender-live-props.jpg)

- **The Blitz race board** on the window sill replays 42's last finished race about every twelve seconds: lamps,
  ready, set, go, and the three coins roll down their rails. The winner is the token that really won, and the others
  trail by how far their price move was behind. Each lane is exactly one turn of a coin's rim, so the marks finish
  upright. The WINS window counts the visitor's own Blitz wins. Point at the board and a race starts, with sound.
- **The Agentic Mining rig** on the terminal has a blade for each agent over five charge pips. The pips are 42's
  numbers: each agent's share of the Points empowered into its passes this week.
- **The wall cards** swap to the visitor's own Agentic Passes.
- **The window film** is 42's 15-second brand film made into a true loop by [`scripts/track_loop.py`](scripts/track_loop.py):
  the camera's drift is measured and removed, and the last two seconds morph into the first two, so nothing jumps.
- **The gate's coins** were rendered by Blender under the room's own sun, then rolled on the page in CSS. A coin is
  a solid of revolution, so the body is one still and only the mark turns on its face. That is how the gate paints
  before three.js has even arrived.

<p align="center"><img src="docs/readme/gate-coins.jpg" alt="The gate's three coin bodies, rendered in Blender" width="60%"></p>

## Sound

- Sound is asked for at the gate, never assumed. Nothing plays before the answer.
- Everything you can touch has a recorded effect: the printer, the slot, the keys, the standees, the cap, the
  tumbler, the race board. That is 36 takes, 320 kB in all, made with ElevenLabs' sound-effects model and levelled
  by [`scripts/sfx_el.py`](scripts/sfx_el.py).
- The music is 42's own soundtrack, "Intelligence Unleashed", the loop 42 plays on its mining pages, at 42's level.

## Two languages

<p align="center"><img src="docs/readme/phone.jpg" alt="The booth on a phone in English, and the gate in Chinese" width="70%"></p>

- Every word is in [`lib/i18n.ts`](lib/i18n.ts), once in English and once in Chinese. The Chinese follows 42's own
  Chinese site: 积分 for Points, 通行证 for the Agentic Pass, 门票 for the ticket.
- Chinese display type is Smiley Sans (得意黑), cut down to the characters the app uses (about 30 kB) by
  [`scripts/zh_font.py`](scripts/zh_font.py). Run it again after changing any Chinese copy.
- The language travels with the link: `&lang=zh` opens the site, the title and the preview card in Chinese.

## Speed

The gate is page markup and CSS, sent in the HTML, so it paints before the room or its code has arrived. The 6 MB
room file loads behind it and is counted to 42 on the third lane. The coin goes in when the room has drawn its first
frames, so the pull-back never shows a half-built booth.

| First visit, cold cache | First paint | Gate answers a tap | Booth ready |
|---|---|---|---|
| Desktop | 0.13 s | 0.09 s | 1.1 s |
| Phone, fast 4G, CPU 4× slower | 0.47 s | 0.75 s | 7.9 s |
| Phone, slow 4G, CPU 4× slower | 0.81 s | 2.9 s | about 35 s |

A return visit reads the room from the browser's own copy (the files are stamped by content and cached for a year)
and has the booth ready in under 2 s on a phone.

## Where the numbers come from

All of it is 42's public data, read on the server (42's API sends no CORS headers). No keys, no login.

| What | From |
|---|---|
| Volume, trades, rank, result | `rest.ft.42.space/api/v1/market-data/leaderboard` |
| Every trade, by day | `rest.ft.42.space/api/v1/market-data/activity` |
| Best and toughest calls, favourite markets | `rest.ft.42.space/api/v1/market-data/closed-positions` |
| Blitz wins, streak and rank | `rest.ft.42.space/api/v1/token-races/leaderboard` |
| Name, avatar, badges | `rest.ft.42.space/api/v1/user/<wallet>/profile` |
| Agentic Passes and their art | `rest.ft.42.space/api/v1/mining/nfts`, `www.42.space/mining/meta/prod/…` |
| The wallet's Points | `www.42.space/api/points/leaderboard` |
| Points held in each pass | `www.42.space/api/mining/points/units` |
| The race board, the rig's pips | `rest.ft.42.space/api/v1/token-races`, `www.42.space/api/mining/points/summary` |

**Points** are the wallet's own plus what its Agentic Passes hold (start Points, the agent pool, empowered Points and
rank rewards). The Points board moves only at the weekly snapshot, while a pass takes Empower as it happens, so the
current week's Empower (from 42's NFT ranking) is left out until the snapshot. Both halves are always read at the
same one, and nothing is counted twice.

42's pictures pass through `/api/img`, which sends them as small WebP files: a first visit that once pulled 4.7 MB of
art now takes about 0.3 MB.

## Run it

Needs Node 20.9 or later.

```bash
npm install
npm run dev            # http://localhost:3400
npm run typecheck
npm run build && npm start
```

## Rebuild the room

```bash
# a review still from one of the named views: hub, dock, wide, mon, left, right, note, sill, rig
LOOK=std blender -b --factory-startup --python blender/room.py -- still out.png hub 48 1280

# bake the four atlases and export room.glb + room.json (about 16 minutes on an M4 Pro)
LOOK=std blender -b --factory-startup --python blender/room.py -- bake blender/out/final 64 1.0
cp blender/out/final/room.glb blender/out/final/room.json public/room/

# changed one prop only? keep the atlases that did not change
# (a new object that casts a shadow changes ROOM: when in doubt, bake everything)
REUSE=ROOM,HERO LOOK=std blender -b --factory-startup --python blender/room.py -- bake blender/out/final 64 1.0

# one prop on a clear background, lit by the room, for the share card
LOOK=std blender -b --factory-startup --python blender/room.py -- cutout blender/out/card/terminal.png terminal 160 1500 "1.85,-3.2,1.55"
```

The helpers are Python, run with [uv](https://docs.astral.sh/uv/). Each file's header has its exact command.

| Script | Makes |
|---|---|
| `scripts/track_loop.py` | the window film's seamless loop |
| `scripts/gate_art.py` | the gate's coins, from Blender's renders |
| `scripts/card_art.py` | the share card's paper and props |
| `scripts/zh_font.py` | the cut-down Chinese display font |
| `scripts/sfx_el.py` | the 36 sound effects |
| `blender/tools/note.py` | the sticky note's writing |
| `blender/tools/diecut.py` | the standees' die-cut art |

## Map

```
app/
  page.tsx                   the page and its link-preview tags
  card/[address]/route.tsx   the share card (1200 × 630)
  api/wrapped/[address]/     one wallet's year
  api/live/                  the race board's race and the rig's Empower figures
  api/img/                   42's pictures, made small
components/
  Gate.tsx                   the gate
  Experience.tsx             the flow: gate, booth, ticket, slot, story, back out
  Room.tsx                   the baked room, the camera, the ticket, the mascot
  RoomLive.ts                the race board and the mining rig
  Story.tsx                  the twelve screens
lib/
  wrapped.ts                 reading 42's public API
  card.ts                    what the card and the summary screen say
  i18n.ts                    every word, in English and Chinese
  boot.ts                    the room's downloads, counted for the gate
  sfx.ts                     sound
blender/
  room.py                    the whole room
  tools/                     the standees' die-cut, the sticky note
scripts/                     film loop, gate and card art, the Chinese font, sound effects
docs/BRIEF.md                the full build notes
```

The full story of every decision, measurement and fix is in [`docs/BRIEF.md`](docs/BRIEF.md).

## Credits

Made by [@0xdegend](https://x.com/0xdegend), a 42 ambassador, as a thank-you to the 42 community.

- 42's brand, scrawl, brand film, soundtrack, Agentic Pass art, agent cut-outs and badge art belong to
  [42](https://www.42.space).
- The Binance and Binance Wallet marks belong to Binance, and the BTC, ETH and SOL marks to their projects. All are
  used as their official vectors, never redrawn.
- Type: Barlow, Barlow Condensed and Chivo Mono; Smiley Sans (得意黑); Caveat Brush and Ma Shan Zheng on the sticky
  note. All under the SIL Open Font License.
- Sound effects made with ElevenLabs.
- Built with Next.js, React, three.js, React Three Fiber and drei. Rendered and baked in Blender Cycles.
