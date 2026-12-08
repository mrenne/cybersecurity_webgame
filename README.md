# Ctrl-C, Ctrl-V

An interactive-fiction web game that prepares high school students for the
**AP Cybersecurity exam** (Course and Exam Description effective Fall 2026).

Players are the newest recruit in the fictional **National Cybersecurity
Defense Force (NCDF)**. Over one hurricane-season week, a group called
**Ctrl-C** works its way toward a city's water supply. Players make story
choices that shape who they trust and how the night ends, and solve real
cybersecurity problems in a simulated Linux terminal to move forward.

*Anything can be copied. Learn to verify the original.*

See **[STORY.md](STORY.md)** for the spoiler-free story overview, act
structure, and AP coverage map.

## Project status

The game is **in development**. The **Prologue, "First Shift" (Unit 1), is
playable** now. Acts I–IV and the finale are next.

After the Prologue, four training simulations from the original prototype
are unlocked. They'll be reused as puzzles inside the later acts.

| Content | Unit | Skills practiced | Status |
|---|---|---|---|
| **Prologue — First Shift** | 1 | Evil twin Wi-Fi, VPNs, phishing indicators and tactics, AI-written phishing, shared secrets vs. voice clones, signs of a password attack, strong passwords, MFA, verifying AI findings | Playable |
| Intel Briefing Alpha | 2 | Adversary types, security controls, defense in depth | Training sim (future Act I drill) |
| Intel Briefing Bravo | 3 | Firewall ACL rule order, NIDS vs. NIPS | Training sim (future Act II drill) |
| Operation Locked Door | 4 | Auth-log forensics, password attacks, firewall blocking, lockout policies, password hashing | Training sim (future Act III) |
| Operation Vault | 5 | Permission strings, `chmod` (octal and symbolic), hash-based integrity checks, access control models | Training sim (future Act IV) |

## Running the game

No build step and no backend. Either:

- Open `index.html` directly in a browser, or
- Serve the folder with `python -m http.server 8642` and open
  <http://localhost:8642>

Progress is saved in the browser's localStorage, including partway through a
chapter. Choose New game in the main menu (or type `reset`) to wipe it.

## Story acts are encrypted

To keep the plot from being spoiled by anyone browsing this repo, each story
act after the Prologue is stored encrypted in `acts/`. Finishing an act
unlocks the next one automatically.

**Teachers:** if your class reaches a unit before finishing the earlier acts,
students can type `unlock <code>` in the game to open the matching act.
Unlock codes come with the teacher materials; they aren't in this repo.

Decryption runs in the browser, so open the game over `https://`, from
`localhost`, or by opening `index.html` directly. Serving it over plain
`http://` from another computer's address (for example `http://192.168.x.x`)
blocks the browser's encryption features, and acts can't be unlocked there.

## How it maps to the AP exam

The exam has 60 multiple-choice questions (70% of the score) and one "Device
Security Analysis" free-response question (30%). In the free-response
question, students analyze simulated sources from a Linux device (policies,
logs, `ls -l` output, firewall rules) and write commands such as `chmod`.

| In the game | Exam alignment |
|---|---|
| Terminal puzzles (log forensics, firewall rules, `chmod`, hashing, `openssl` encryption) | Free-response skills: cite log evidence, interpret permissions, write commands |
| Scenario-based story decisions and end-of-act drills | Multiple-choice section |
| The finale, built from one device's policy, logs, permissions, and firewall | A full rehearsal of the Device Security Analysis FRQ |
| `man` field manual | Essential knowledge from the CED |
| Readiness report by unit | Feedback on progress toward a 5 |

The story's acts follow the course unit order (Units 1 through 5), so students
can play each act as they reach that unit during the year.

## Files

- `index.html` — page shell (header, terminal, sidebar)
- `style.css` — minimalist dark theme
- `assets/` — League Spartan font (SIL Open Font License) and UI icons
- `menu.js`, `menu.css` — main menu: continue, new game, chapter select, how to
  play, settings, teacher notes, credits
- `game.js` — engine: virtual filesystem, shell commands, story scenes and
  choices, tracked relationships, multiple-choice and free-answer modes,
  scoring by unit, save and resume
- `story.js` — the Prologue (readable)
- `acts/` — later story acts, encrypted, plus `manifest.js` listing them
- `tools/build-acts.mjs` — encrypts acts from a private source folder
  (`node tools/build-acts.mjs`)
- `assets/characters/` — character portraits shown beside the terminal,
  built from the recipes in `characters/cast.json` by
  `python tools/make-characters.py <path-to-2d-character-creator>`
- `assets/map/map-data.js` — Port Calder coastlines, rivers and streets for the in-game
  map (`map` command or the sidebar), traced by `python tools/make-map.py`
  from the land/water sample in `map/calder-bay.fmg.json`
- `missions.js` — field-manual entries and the training simulations
- `STORY.md` — spoiler-free story overview
- `ap-cybersecurity-course-and-exam-description.pdf` — the official College
  Board course and exam description

## Roadmap

- ~~Interactive-fiction engine: story scenes, choices, tracked relationships~~
  (done); multiple endings
- ~~Prologue~~ (done); Acts I–IV, reusing and expanding the training sims
- Finale that replicates the full five-part Device Security Analysis FRQ
- End-of-act exam drills and a readiness report by unit

## Credits

- Story by Mike Renne with help from generative AI technologies.
- UI style and icons: [Minimalist UI](https://hazestormstudio.itch.io/minimalist-ui)
  by Hazestorm Studio
- Font: League Spartan (Spartan MB), SIL Open Font License, included in
  `assets/fonts/`
- Character art: [2D Character Creator](https://github.com/pjanaya/2d-character-creator)
  by Pablo Anaya, MIT License (Copyright (c) 2020 Pablo Anaya). Portraits in
  `assets/characters/` are assembled from its parts.
- Map geography: [Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator)
  by Max Haniyeu (Azgaar), MIT License. Port Calder's coastline and rivers
  come from a map it generated (seed and settings in `map/calder-bay.fmg.json`;
  license in `assets/map/`).
