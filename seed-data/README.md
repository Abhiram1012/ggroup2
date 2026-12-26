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

## Student access

Open **APPSC Group 2 — Prelims**, then choose a paper under **Mock tests**. Mock 09 has separate **Start in English** and **Start in తెలుగు** actions. Mock 10 is currently English-only.

The supplied Mock 09 workbook labels its source rows as `draft`. The app includes the paper as ready to attempt because the project owner requested a usable student exam. Answer content is taken from the supplied file.
