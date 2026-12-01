# BibleLearn: project conventions

## Language: US English

The audience is in the United States. Everything learners or reviewers read
(notes, quiz items, app screens, the review page, the README) uses US English:

- US spelling: honor, favor, behavior, color, center, gray, canceled, practiced, toward.
- US words: "waiting line" or "line," not "queue."
- US punctuation: commas and periods go inside closing quotation marks
  (“Our,” not “my”). Colons and semicolons stay outside.
- Serial comma in every list of three or more: “day 1, day 3, and day 7.”

Scripture is quoted exactly as the BSB prints it and is never edited.

## Design rules

- No countdown or clock anywhere in a session. The seven-minute length is a
  design budget for the content, not something shown to learners. Progress is
  shown only as the step bar, which moves when the learner moves on.

- Practice exercises (blanks, spot the change, first letters, phrase order,
  match the halves, which passage) are built only from the BSB text and
  approved quiz items; never add exercise content that hasn't been reviewed.
- Feedback stays on the device unless the tester chooses to share it. No
  analytics, accounts, or network calls beyond loading the app itself.

## Content rules

- Never quote scripture or type Greek or Hebrew from memory. Pull it with
  `tools/ref.py` (BSB USFM) or `tools/words.py` (STEPBible data).
- Edit `content/sessions.json`, then run `python3 tools/build.py`. The build
  validates every quiz item against the BSB text. Commit the regenerated
  `app/passages.json` with it.
- Notes stay ecumenical, leaning moderate to progressive: say where the
  original is ambiguous, describe differences between traditions without
  taking sides, and keep a "Reading with care" note on each passage.
- After changing files in `app/`, bump `VERSION` in `app/sw.js` and run
  `node tools/e2e.js`.
- New passages start with `"draft": true`. Drafts go to the review page
  (`content/all-passages.json`), never the live app, until the owner approves
  them. Test drafts by running `tools/e2e.js` with `APP_DIR` pointing at a
  copy of `app/` whose `passages.json` is `content/all-passages.json`.
