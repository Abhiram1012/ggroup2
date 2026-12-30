# APPSC Group 2 mock papers

The student catalogue presents two full-length papers:

- **Mock 09:** the supplied paper, with matching English and Telugu versions. Each version has 150 questions, 150 minutes, +1 for a correct answer and −0.33 for an incorrect answer.
- **Mock 10:** an English practice paper assembled from the APPSC question bank included with the project. It uses the same 150-question format and marking scheme. It is a practice paper, not an official APPSC paper.

Mock 09 keeps the supplied order across five sections: Indian History, Geography, Indian Society, Current Affairs and Mental Ability. Its English and Telugu translations share question groups.

## Source files

- `group2_prelims_mock09_review.xlsx` — supplied workbook and review tracker.
- `group2_prelims_mock09_source.csv` — supplied Mock 09 question data.
- `group2_prelims_mock09_import_ready.csv` — combined platform import file.
- `group2_prelims_mock09_{ih,soc,ca,geo,ma}_import.csv` — subject-sized Mock 09 files.
- `group2_prelims_mock10_source.csv` — English questions used for Mock 10.
- `../backend/src/main/resources/seed-data/` — copies loaded by the backend seeder.

## Workbook corrections (30 December 2026)

All ten review workbooks in `original-question-papers.zip` were audited and corrected. The original zip remains in Git history (`git show 3cd97cf:seed-data/original-question-papers.zip`).

- **Missing logo:** every `Summary` sheet had no embedded logo. The correct `group2.in` logo (the same asset used at `frontend/public/group2-logo.jpg`) is now embedded at `H1` with proportional sizing (64 px height) and the title row height adjusted so text and logo do not overlap.
- **Mock 10 missing columns:** `group2_prelims_mock10_review.xlsx` and `group2_prelims_mock10_import.csv` were missing `source_reference`, `year_tag`, `month_tag`, `writer` and `reviewer`. They are added in the standard position before `status` (blank values, matching the other nine papers). The Mock 10 `Summary` formulas now count `sme_verdict` from column `Z` instead of `U`.
- **Verified clean:** all ten workbooks and CSVs have 150 unique question IDs, 30 questions in each section (`IH`, `GEO`, `SOC`, `CA`, `MA`), no duplicate question text, valid answer keys (A–D) and a non-blank English explanation for every question. No question content or answer key was changed.
- **Copies:** corrected Mock 09 review workbook, Mock 10 review workbook and Mock 10 import CSV are also available directly under `seed-data/`.

## Student access

Open **APPSC Group 2 — Prelims**, then choose a paper under **Mock tests**. Mock 09 has separate **Start in English** and **Start in తెలుగు** actions. Mock 10 is currently English-only.

The supplied Mock 09 workbook labels its source rows as `draft`. The app includes the paper as ready to attempt because the project owner requested a usable student exam. Answer content is taken from the supplied file.
