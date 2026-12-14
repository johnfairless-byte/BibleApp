# BibleLearn

**https://biblelearn.pro/**

An installable mobile web app for learning key scripture passages by heart in
seven-minute sessions, using the Berean Standard Bible (BSB).

Each session has seven steps, sized to take about seven minutes in all: settle
(about 0:30), read (1:00), understand (1:45), check (0:45), recall (1:15),
order (0:45), and carry (1:00). The app shows no clock; a quiet step bar shows
where you are. Each passage comes back on day 1, day 3, and day 7, and recall
gets harder each time: three choices, then five, then typing the word. After
that come refresher sessions.

## Exercises

The practice steps change from session to session so the weeks don't feel the
same. A passage session is settle, read, understand, check, a recall exercise,
an ordering exercise, and carry:

| Session | Recall exercise | Ordering exercise |
|---|---|---|
| Day 1 | Fill in the blank (odd weeks) or spot the change (even weeks) | Phrase order or match the halves, alternating |
| Day 3 | The other of the two | The other of the two |
| Day 7 | First letters | Phrase order or match the halves |
| Refreshers | Typed blanks, spot the change, and first letters in turn | Alternating |

Match the halves is used only where a passage has at least three poetic
couplets; prose passages always use phrase order. A mixed review (which
passage, spot the change, first letters, carry) is offered once two passages
are started and suggested after every six sessions. Every exercise is built
from the BSB text and the approved quiz items, so it needs no separate review.

Testers can try any exercise from the About screen. After each session the app
asks "How did today feel?" (Fresh, Fine, or Same as last week, plus an optional
note). Answers stay on the device until the tester taps Share my feedback.

The finish screen of each passage session offers an optional calendar reminder
for the next session with that passage (day 3, day 7, or the next refresher),
at a time the learner picks. The app makes the calendar file on the phone and
hands it to the phone's calendar; nothing is sent anywhere, and the time is
remembered for next time.

## The passages

| Week | Passage | Reference |
|---|---|---|
| 1 | The Lord’s Prayer | Matthew 6:9–13 |
| 2 | The Shepherd Psalm | Psalm 23 |
| 3 | The Beatitudes | Matthew 5:3–10 |
| 4 | The Priestly Blessing | Numbers 6:24–26 |
| 5 | What the Lord Requires | Micah 6:6–8 |
| 6 | Love Is Patient | 1 Corinthians 13:4–8 |
| 7 | The Word Became Flesh | John 1:1–5, 14 |
| 8 | I Lift Up My Eyes | Psalm 121 |
| 9 | Where You Go, I Will Go | Ruth 1:16–17 |
| 10 | A Time for Everything | Ecclesiastes 3:1–8 |
| 11 | Wings Like Eagles | Isaiah 40:28–31 |
| 12 | Good News to the Poor | Luke 4:16–21 |
| 13 | Nothing Can Separate Us | Romans 8:38–39 |
| 14 | The Fruit of the Spirit | Galatians 5:22–23 |
| 15 | In God’s Image | Genesis 1:26–28 |
| 16 | The Call of Abram | Genesis 12:1–3 |
| 17 | God’s Name at the Burning Bush | Exodus 3:13–15 |
| 18 | Hear, O Israel | Deuteronomy 6:4–9 |
| 19 | Be Strong and Courageous | Joshua 1:7–9 |
| 20 | Samuel Hears His Name | 1 Samuel 3:8–10 |
| 21 | Elijah on the Mountain | 1 Kings 19:11–13 |
| 22 | Two Paths | Psalm 1 |
| 23 | The Work of Your Fingers | Psalm 8:3–9 |
| 24 | God Is Our Refuge | Psalm 46:1–3, 10–11 |
| 25 | Create in Me a Clean Heart | Psalm 51:10–12 |
| 26 | Make a Joyful Noise | Psalm 100 |
| 27 | You Have Searched Me | Psalm 139:1–6 |
| 28 | Trust in the LORD | Proverbs 3:5–6 |
| 29 | Swords into Plowshares | Isaiah 2:2–4 |
| 30 | The Call of Isaiah | Isaiah 6:1–3, 8 |
| 31 | Unto Us a Child Is Born | Isaiah 9:6–7 |
| 32 | Called by Name | Isaiah 43:1–3 |
| 33 | A New Covenant | Jeremiah 31:31–33 |
| 34 | The LORD’s Loving Devotion | Lamentations 3:22–24 |
| 35 | Let Justice Roll | Amos 5:21–24 |
| 36 | The Magnificat | Luke 1:46–53 |
| 37 | Shepherds in the Fields | Luke 2:8–14 |
| 38 | For God So Loved the World | John 3:16–17 |
| 39 | Come to Me | Matthew 11:28–30 |
| 40 | The Greatest Commandment | Mark 12:28–31 |
| 41 | The Least of These | Matthew 25:35–40 |
| 42 | A New Commandment | John 13:34–35 |
| 43 | The Vine and the Branches | John 15:4–5 |
| 44 | The Resurrection and the Life | John 11:25–26 |
| 45 | Pentecost | Acts 2:1–4 |
| 46 | Be Transformed | Romans 12:1–2 |
| 47 | A New Creation | 2 Corinthians 5:17–18 |
| 48 | The Mind of Christ | Philippians 2:5–11 |
| 49 | Rejoice in the Lord | Philippians 4:4–7 |
| 50 | Clothe Yourselves with Love | Colossians 3:12–14 |
| 51 | Let Us Love One Another | 1 John 4:7–12 |
| 52 | All Things New | Revelation 21:1–5 |

New passages start as drafts (`"draft": true` in `content/sessions.json`).
Drafts appear on the review page but not in the live app. After review,
remove the `draft` flag, rebuild, and update the passage lists in the
handouts (`share/`) before reprinting.

## Layout

```
app/                  the deployable app (static files, no build step needed to serve)
  index.html          page shell, with links to the manifest and icons
  app.js              sessions, spaced review, offline storage of progress
  app.css             styles (light and dark)
  sw.js               offline cache
  manifest.webmanifest, icons/, fonts/ (EB Garamond and Figtree, SIL OFL)
  passages.json       GENERATED by tools/build.py
content/
  scripture.json      BSB text parsed from USFM by tools/usfm.py
  sessions.json       authored notes and quiz items (edit this)
  review.json         optional: review decisions by item id, attached at build
review/template.html  the quiz review page (review.html is generated)
tools/
  usfm.py             extracts passages, poetry lines, and footnotes from BSB USFM
  ref.py              looks up any BSB verse, used to check cross-references
  words.py            pulls word-level data (STEPBible TAGNT/TAHOT) for the passages
  build.py            merges text and sessions, validates every quiz item against the text
  review_page.py      builds review/review.html from app/passages.json
  icons.js            renders the app icons
  e2e.js              walks every step of every passage in a real browser
```

## Common tasks

Rebuild after editing `content/sessions.json`. The build fails if any blank,
ordering phrase, or line to carry doesn't match the BSB text, or if a wrong
choice would also fit the verse.

```bash
python3 tools/build.py
```

Run the end-to-end test. It serves `app/` on port 8765.

```bash
node tools/e2e.js
```

Regenerate the scripture from source. The source is BSB USFM from
`github.com/usfm-bible/examples.bsb`, a markup fork of the BSB text as of
August 2024, with no changes to the wording.

```bash
git clone --depth 1 https://github.com/usfm-bible/examples.bsb /tmp/bsb
```

```bash
python3 tools/usfm.py /tmp/bsb > content/scripture.json
```

## Hosting

The app is published to GitHub Pages by `.github/workflows/pages.yml` on every
push to `main`, at the custom domain **https://biblelearn.pro/** (set under
Settings → Pages → Custom domain). The old address,
`johnfairless-byte.github.io/BibleApp/`, redirects there.

The workflow reruns `tools/build.py`, so a quiz item that no longer matches the
BSB text stops the deploy. Commit the rebuilt `app/passages.json` along with
any change to `content/sessions.json`.

To install on a phone, open that address. On iPhone, tap Share, then Add to
Home Screen. On Android, use the Install button in the app or the browser menu.

After changing files in `app/`, bump `VERSION` in `app/sw.js` so installed
copies pick up the update.

## Sources and credits

- Scripture: Berean Standard Bible, dedicated to the public domain.
- Word-level data used in the notes: STEPBible.org (Tyndale House, Cambridge),
  CC BY 4.0. It is credited on the app's About screen.
- Fonts: EB Garamond and Figtree, SIL Open Font License (licenses in `app/fonts/`).

## Sharing

`share/` has what you need to invite people:

- `biblelearn-handout.pdf`: a one-page US Letter handout with the QR code
  and install steps for iPhone and Android.
- `biblelearn-handout.png`: the same page as an image, for email or a slide.
- `biblelearn-handout-half.pdf`: two half-page cards (5.5 x 8.5 in) on one
  landscape Letter sheet, with a cut line, for bulletin inserts.
- `biblelearn-qr.png` and `biblelearn-qr.svg`: the QR code alone, for
  bulletins and slides. Use the SVG for print at any size.

The passage lists in both handouts are filled in from `app/passages.json` when
the handouts are built, so rebuild them after publishing new passages. Both
handouts group the titles by section of the year (Foundations, God and Israel,
Psalms and wisdom, and so on); the sections are set in `share/build.js`. To change anything else in a handout, edit
`share/handout.html` or `share/handout-half.html`, then rebuild. The build checks that every card fits and that each printed QR
code scans to the app.

```bash
npm install --no-save qrcode jsqr pngjs
```

```bash
node share/build.js
```

## Group guides

`share/biblelearn-group-guide-<section>.pdf` is a printable guide that helps
small groups meet around the app: two pages on how to meet (rhythms, a
seven-step meeting, and notes for whoever is leading), then one page per
passage with the BSB text, first letters for saying it together, the note
phrases, the "Reading with care" note, carry lines, discussion questions, and
a prayer suggestion.

The questions and prayers are in `content/group-guide.json`, one entry per
section of the year. New guides start with `"draft": true`, which prints a
draft notice until they are approved. Build with `node share/guide.js` (or
`node share/guide.js foundations`). The build stops if a passage in the
section has no questions or isn't live yet, if anything in quotation marks
doesn't match the passage or its reviewed notes, or if a page overflows.

| Guide | Weeks | Status |
|---|---|---|
| Foundations | 1–14 | Approved (open to pastor cohort feedback) |

Open task: guides for the other five sections (weeks 15–52) wait until the
pastor advisory cohort has reviewed the Foundations guide, so their feedback
shapes the rest.

## Study booklets

`share/biblelearn-booklet-<section>.pdf` is a printed study booklet for one
section of the year, on half-letter pages (5.5 x 8.5 in) that fold into a
stapled booklet. Each week takes four pages, two spreads: the passage facing
its six notes, then day 1 (two questions) and day 3 (fill in the blanks from a
word bank) facing day 7 (say it from the first letters) and the carry lines.
Answers are at the back. Every exercise comes from the passage's reviewed
items; answer choices are shuffled once, by a fixed seed, so the right answer
isn't always first. A dashed box marks where each week's audio QR code will go.

Build with `node share/booklet.js foundations` (the whole section) or
`node share/booklet.js foundations --weeks 1,2` (a sample). The build stops if
a page overflows or the page count isn't a multiple of four.
`FIT=all node share/booklet.js` checks that every live passage's four pages
fit. `share/print-common.js` holds the passage layout and first-letters rule
shared with the group guides.

| Booklet | Weeks | Status |
|---|---|---|
| Foundations | 1–14 | Complete: 64 pages, with three answers pages and two notes pages; audio QR codes to come |

## Audio scripts

`tools/audio_script.py` writes a recording script for a passage's weekly audio
to `share/audio-scripts/`: Track 1 reads the passage slowly; Track 2 leads the
listener phrase by phrase, with timed silences to repeat each phrase, then the
whole passage once more. The words come from `app/passages.json`, so the
script matches the BSB text exactly; verse numbers and quotation marks are
left out because they aren't spoken. Run
`python3 tools/audio_script.py lords-prayer` (or `--all`).

Scripts are written for Foundations, weeks 1–14. Each phrase in Track 2 is
three to fourteen words; one- and two-word lines are said with the line before.

