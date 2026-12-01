# Floe

A daily ice-sliding puzzle for Reddit, made by SolWhale Labs.

Pip the seal pup slides across the ice and does not stop until a rock, a
snowdrift or the edge of the floe stops him. Collect every fish, then dive into
the ice hole, in as few slides as you can. There is one new floe every day, and
everyone in the community gets the same one.

Source: https://github.com/solwhalelabs/floe-daily-puzzle

## How to play

- **Swipe** on the board, press the **arrow keys** (or WASD), or tap the
  **arrow buttons** to slide Pip.
- Pip keeps sliding until something stops him: a **rock**, a **snowdrift**,
  the **edge**, or the **ice hole**.
- Fish are collected as Pip slides over them.
- Once every fish is caught, slide into the ice hole to finish.
- **Par** is the fewest slides the floe can be solved in. Match par for three
  stars, stay within two slides of it for two.
- **Undo** and **start over** are always available. Only your finishing route
  counts.

New players get a three-slide practice floe that teaches every rule by doing it.

## Features

- **A new floe every day.** The board comes from the date (UTC), so every
  player gets the same puzzle. Each board is checked by a solver before it is
  used, so every floe is solvable and par is exact.
- **A weekly difficulty curve.** Monday is a calm 6x6 floe with one fish;
  Sunday is a blizzard: 8x8, three fish, snowdrifts and a long par.
- **Today's trail.** After you finish, a heat map shows the tiles everyone's
  routes crossed that day, so you can see how the community thought about
  the same puzzle.
- **Daily leaderboard and spread.** Fewest slides first, then fastest time,
  plus a chart of how many slides everyone needed.
- **Streaks.** Solve on the day to keep your streak going.
- **Share and comment.** Share a result card with no spoilers, or reply to the
  pinned results thread under each day's post with one tap.
- **Fair results.** The server replays every submitted route against the day's
  board before it counts, and times come from the server clock.
- **Archive.** Older daily posts stay playable; only same-day solves count
  towards streaks.
- **Works signed out.** Anyone can play. Signing in saves your result, streak
  and place on the leaderboard, and a finished route is kept across sign-in.

## For moderators

- Installing the app creates today's floe post.
- A new post is created automatically every day at 00:05 UTC.
- Moderators can also use **Post today's Floe** from the community menu.

## Demo

Screenshots of the feed post, practice floe, daily board, result card, today's
trail and the results thread are in `docs/media/` (01–08). A short walkthrough
GIF, assembled from those shots, is at `docs/media/09-demo.gif`.

There is no video file in this repository.

## Run it in your own playtest community

Floe is a Devvit Web app. The source is at
https://github.com/solwhalelabs/floe-daily-puzzle. Clone it, then run the app
in your own Reddit playtest subreddit (Node.js 24 or newer; see `.nvmrc`):

```
git clone https://github.com/solwhalelabs/floe-daily-puzzle
cd floe-daily-puzzle
npm ci
npx devvit login
npx devvit playtest <your-test-subreddit>
```

Devvit will post a playtest thread in that community. Open it, press Play, and
you get the three-slide practice floe, then today's floe.

The hosting Reddit account is currently under review, so the live demo post may be unavailable. The gallery screenshots and walkthrough GIF show a full run. The source is at https://github.com/solwhalelabs/floe-daily-puzzle so you can use the run steps above.

## Development

Built with Devvit Web, React, Hono and Vite.

```
npm ci
npm run test:unit   # puzzle, solver, replay, streak and storage tests
npm run test:types  # type check
npm run lint
npm run build
```

Project layout:

- `src/shared/floe.ts`: daily generator, sliding rules, solver, replay, streaks
- `src/server`: API, Redis storage, daily post scheduler
- `src/client`: launch card (`splash.tsx`) and the game (`game.tsx`)

Made by SolWhale Labs.
