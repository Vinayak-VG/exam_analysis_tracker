# Prelims notebook

A website that tracks UPSC prelims test scores and turns every mistake into something to learn from.
It is plain HTML, CSS and JavaScript, so there is nothing to install.

**Open it:** double-click `index.html`.

## Adding a test

1. Put both PDFs in `pdfs/`: the scorecard and the question booklet. Keep "Level 1 - Test 5" in the file names. A "(1)" at the end is fine.
2. On a Mac, run `python3 tools/add_test.py 5`.
3. Write `annotations/test-05.json` in the same shape as the others: topics, takeaways, and the booklet sentences that back each takeaway. Run the command again.

The importer refuses to add a test if the answers do not add up to the score on the scorecard.

## Where the explanations come from

Questions, options and full explanations are the booklet's own words. Each takeaway is a short summary with the booklet sentences and page numbers it rests on. The importer checks all of this against the PDF text and stops if a passage is not there.

## Changing what a page shows

Each card on Home, Insights and the test pages is a separate panel. `js/layout.js` lists the panels on each page. Move a line to reorder, delete it to remove. New panels go in `js/panels/`.

## Where things are

| Path | What it holds |
|---|---|
| `pdfs/` | The scorecards and booklets. Kept on your computer, never uploaded |
| `annotations/` | Topics, takeaways, sources and corrections for each test, edited by hand |
| `data/` | Built by the importer, do not edit |
| `js/`, `css/` | The website |
| `tools/` | The PDF importer (needs macOS) |

## The daily game

"Daily 20" picks 20 questions that were wrong or skipped. Most come from the newest tests, up to 5 places go to subjects that recent tests did not cover, and topics take turns. The rules are at the top of `js/game.js`.

A right answer is 10 points, or 15 from the third in a row. Finishing the set adds a day to the streak. Seven days in a row earn a spare day, which is used by itself if a day is missed.

Subjects, dates, syllabus and reading lists come from the study plan PDF in `pdfs/`. The importer reads it into `data/plan.js`.

## Online saving

Until this is set up, progress stays in the browser it was made in. It uses a free Firebase project, and no payment card is needed.

1. Open https://console.firebase.google.com and add a project. Google Analytics is not needed.
2. **Authentication**: turn on the **Email/Password** sign-in method. Then, in the **Users** tab, add the student's email and a password.
3. **Authentication, Settings, User actions**: switch off account creation, so nobody else can sign up.
4. **Firestore**: create a database in **production mode**, in a location near you (`asia-south1` is Mumbai). In its **Rules** tab, replace everything with the contents of `cloud/firestore.rules` and publish.
5. **Project settings, General, Your apps**: add a web app. Copy `apiKey` and `projectId` into `js/config.js`.

The two values in `js/config.js` are safe to publish. They only name the project. The rules let each person read and change only their own progress, and let nobody delete it.

Every save first reads the online copy and joins it with the browser's copy, so two devices never overwrite each other. A copy of the previous day's progress is kept in `users/<id>/backups`.

The tests themselves are part of the website, so signing in protects progress and notes but does not hide the scores or questions.
