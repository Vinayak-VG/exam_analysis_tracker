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

Notes, reasons and revision progress are saved in the browser, not in these files. They do not move between phone and laptop on their own. Use "Save a backup" and "Load a backup" at the bottom of the page.
