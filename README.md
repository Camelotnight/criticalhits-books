# criticalhits-books

Author site for Robert Hasleton and *The Jovian Crisis*, Book One of The Capa Incident. Static Astro site, deployed to GitHub Pages at `books.criticalhits.net`.

© 2026 Robert Hasleton. All rights reserved. No license is granted for any part of this repository.

## Run it

```sh
npm install
npm run dev              # http://localhost:4321
npm run build            # static output in dist/
npm run check:spoilers   # fails if a banned term appears anywhere
```

Node 22.22 or newer.

## Sign-up

One Kit form serves the whole site: `KIT_FORM_ID` (`10222508`, the ARC list) in `src/config.ts`. Every sign-up box and "Count me in" button posts to it, and its success redirect points at `https://books.criticalhits.net/thank-you/`.

`SIGNUP_MODE` is `'arc'`, so the box asks for advance reader copies. **On or after December 22, 2026:** set `KIT_FORM_ID` to the newsletter form, set `SIGNUP_MODE` to `'newsletter'` (the approved list copy), and redeploy.

## Kit setup

The sign-up is a plain HTML form that posts to `https://app.kit.com/forms/<KIT_FORM_ID>/subscriptions` with the field `email_address`. No Kit script is loaded, so the site sets no cookies. In Kit:

1. Create the form and copy its numeric ID into `src/config.ts`.
2. Under the form's settings, set the success action to redirect to `https://books.criticalhits.net/thank-you/`.
3. Set the incentive/confirmation email to the "quick hello" the thank-you page promises.

## Going live

1. Merge to `main`. The workflow in `.github/workflows/deploy.yml` builds, runs the spoiler check, and deploys.
2. In the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.
3. DNS: add a CNAME record `books` → `camelotnight.github.io`.
4. Back in **Settings → Pages**, confirm the custom domain `books.criticalhits.net` (it's also in `public/CNAME`), wait for the certificate, then tick **Enforce HTTPS**.

## Content rules

- Only approved marketing copy. No manuscript, ARC files or Beat Text in this repo.
- Nothing past the store blurb and Act 1. `npm run check:spoilers` guards the known terms (stored as hashes in `scripts/spoiler-check.mjs` so the script doesn't name them); CI runs it on every deploy.
- Every ship and world fact traces to the vault. See `docs/canon-check.md` before changing a number.
- The ship's spin gravity (0.6 g, 16 m drum, about 8.3 RPM, 7.2 s chirp) is locked canon. Thrust gravity is separate; don't mix them.

## The encyclopedia

`/wiki/` is a spoiler-free encyclopedia of the world. Each article is one Markdown file in `src/content/wiki/`, with its facts, an "At a glance" box and an optional **Behind the science** note:

```md
<aside class="science">

## Behind the science

Real research goes here.

</aside>
```

An article can also carry an in-world sidebar, **Field notes**: a short evaluation report filed by Dr. Gavin Macaraeg, a USN materials researcher sent to Jupiter to test Belt gear for certification. Same shape, placed before the science box:

```md
<aside class="fieldnote">

## Field notes

### Title of the note

<p class="byline">Dr. Gavin Macaraeg · USN materials researcher</p>

*Site. Item. Who ran the test.*

**Method.** ... **Observation.** ... **Finding.** ... **Assessment.** ... **Note.** ...

</aside>
```

Gavin's register, so new notes match the first four:

- It is a report, not an anecdote. Run-in heads, short declaratives, about 250 to 300 words.
- The humor is understatement. He records something alarming or absurd in the same level voice as everything else. Nobody falls over.
- Everyone is competent. The Capa technician, crew chief or cladding fitter is the expert of record, runs the test, and gets one plain line of dialogue.
- The recurring joke is the form: the gear beats the standard and is still "nonconforming."
- The book's PROSE rulings apply to his prose: no negative contractions, no corrective reframes, no "shoulder", no em-dashes, real terms over invented ones, no new coined slang.
- No invented numbers. If the vault has no figure, the report does without one.

Each field note can carry its own audio: an MP3 in `public/audio/field-notes/<article-slug>.mp3`, linked by a `<div class="listen">` player placed right under the byline. One file per note, named after its article.

The `inshort` field in an article's front matter fills the "New to the book?" box: two or three `[label, sentence]` rows written for a first-time reader. In the glossary data, `start: n` puts a word in the "Start here" list and `more: 'slug'` links it to its article.

Rules: world facts only, never plot; nothing the book treats as a reveal; no Book 2. The `sources` field in each file records where every fact came from in the vault and is never shown on the site. The quick glossary (`/wiki/glossary/`) lives in `src/data/glossary.ts`.

## The one approved excerpt

`/read/the-rescue/` carries all of Chapter Four, “The Rescue”, as text (`src/data/the-rescue.ts`) and as AI narration (`public/audio/read/the-rescue.mp3`, Kokoro voice Onyx, 64k mono). The author approved it on 2026-11-21 as the site’s single exception to the no-manuscript rule; it is his prose, unedited. Keep it the only excerpt (KDP Select allows a sample of up to 10%). Beside the text runs Kade's **suit display**, a visual readout (clocks, an abstract path through the *Second Chance*, the Bees, the survivors' traces) driven by the narration or by scroll position. It is folded only from cues at or before the current paragraph, so it never runs ahead of the text; red's gate keeps the captain, bodies, breaker bar, lockout, spool and flight recorder off it. The lead-in, share text and pull quotes never use the chapter’s clues about the *Second Chance*, never feature the spool, and never name the survivors.

## The World page

`/world/` is `src/components/WorldApproach.astro`: one self-contained file (markup, styles, script) with three zoom paths from the system view: L4 (the Trojans, the corridor, Minerva's tiers), Callisto (Hell One, then Skuld City rim to rim) and L5 (Patroclus). Places only, never events: the Callisto places first appear in Act 2 and are cleared as places. Skuld City carries the trading: one price ticker, shown on both Callisto views (`TICK` in the script) with helium-3 against the shu standard, and 18 metals in shu per kilogram with scarcity marks. The prices are invented and illustrative (the author set the scale, 2026-11-20); platinum-group metals are cheap from Belt metal asteroids, rare earths stay dear. Minerva, Hercules I and Hercules II sit at the corners of an equal-sided triangle, about 50,000 km a side; Hercules is drawn far larger than Minerva, never to scale.

Beside the map runs the **Minerva Traffic** channel: in-world radio calls that change with the scale (`AMBIENT` in the script). *Cooper's Reach* departs once per visit on the corridor (`REACH_ARC`), with Cassandra on comms, and her marker moves on the map. The channel stops when it is off screen, and stays still under reduced motion. Calls are new writing in the book's register, never manuscript text. Ship names: *Cooper's Reach* and *Haldane's Theorem* (canon), *Bad Penny*, *Dauntless* and *Cold Comfort*. Deep links: `?stop=2&calls=8`.

The corridor step (`#minerva/corridor`, layer 2 of `src/components/WorldMap.astro`) is drawn to scale: the triangle at about 50,000 km a side, with each station enlarged in a lens. The dotted bands and hatching inside the hulls are the author's own pen strokes, traced from a hand drawing and kept inside the station outlines; every outline stays straight. Under the drawing runs a departure timeline (the last inline script in the file): one ship, *Paid in Full*, leaves the holding stack for the Hercules yards on a compressed clock. It plays once, then waits; the Replay button or the ship on the drawing plays it again. Every event carries a short definition, shown on hover and under the timeline when selected. The radio is hidden on this step, because the timeline carries its own exchange. Under reduced motion, or with the motion switch off, the timeline holds at Coast.

**One drawing language for every World view (2026-12-06).** Every deep view uses the same two-column frame: the locator and ladder on the left, the drawing on the right, and the radio under the drawing and its card (the script moves the radio into the stage in a deep view and back beside the list in the first view; on a phone it stays a pinned line). The L4, Callisto and Patroclus drawings are flat line work in the corridor's language:

- Type: sentence-case Literata, `.cm` for names and `.cs` for secondary notes. No capitals-only or letter-spaced labels.
- Three line weights: 2.4 for the main route or the hero outline, 1.3 for structure, .8 for zones and secondary routes.
- One meaning per dash pattern: `1.5 4` dotted is a traffic route, `6 5` dashed is a zone boundary, `4 3` is the approach line, and the fine dotted bands inside hulls are the author's pen strokes. Shadow sides carry flat diagonal hatching.
- Gold is only for craft under way, the timeline marker and burn, and the keep-out ring.
- No hotspot rings. A drawn thing and its label are the pointer target (`data-item` on a `.chit` group, matched to the step's `items` by id); hover and selection change colour and underline only. The list under the drawing is the keyboard's way in.
- The left rail is one bordered panel: a strip locator (the Sun, Jupiter's orbit, and L4, Jupiter with Callisto, and L5 at their true sixty degrees, the current place in gold; it turns with the view, so the current place always sits at the centre right, looking back at the Sun) over one list of views, with Minerva's three scales (L4 Trojans, ~50,000 km, Axis to rim) tucked under Minerva Station.
- Each step has a header row (its title, and the field line at the right), the drawing, and a one-line note butted under the drawing. Hovering a drawn thing or a row in the list shows that thing's single sentence in the note (`LINES` in the script); otherwise it shows the selected one. The step's own panel follows: the Skuld City exchange on Callisto, the departure timeline on the corridor.
- Prices are in shu, never credits.
- The belt, the two Trojan swarms and the Patroclus cluster dots are placed from measured raindrops, with the data in `src/data/natural-scatter.json`; and the pen pressure in every drawing's hatching, strokes and dots (stroke width, dot size and ink only, no point moved) is read from the same rain, with the fields in `src/data/pen-pressure.json` (Hektor and Patroclus have their own fields; the other drawings read the Patroclus field, stretched over them). Both are applied at build time by `src/components/worldPen.ts`.
- A step change fades the old drawing out before the new one fades in, and the first view's fly-in zoom is clipped to the map's frame.

On Minerva's tiers a **weight calculator** (`weigh` in the component) shows what a scale would read on each tier for the reader's Earth weight, in pounds or kilograms, using the canon tier gees (axis 0, Minerva General 0.8, administrative 0.9, senior offices 1.0, the Sump 1.2). Picking a tier rides the elevator there. The value is remembered in the browser only.

## Layout

```
src/config.ts               placeholders and site constants
src/data/ship.ts            Cooper's Reach hotspot facts
src/data/places.ts          old Jovian map facts (JovianMap, no longer on /world/)
src/components/Explorer     shared shell for the two interactive diagrams
src/components/ShipModel    ship page figure: 3D model, with the flat profile as fallback
src/scripts/ship-model.js   the 3D model (three.js), ported from the vault's working model
src/components/ShipProfile  flat side-profile SVG
src/components/JovianMap    system map SVG
src/pages/                  home, book, ship, world, about, thank-you, 404
docs/canon-check.md         fact-by-fact sources
```
