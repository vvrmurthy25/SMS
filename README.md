# School Management System — ZPHS Gurajanapalli

Free school management website for small schools. Head Master signs in with Google; all school data stays in the HM's own Google Drive.

Live site: https://smartschoolhub.pages.dev

## Folders
- `web/` — the website that Cloudflare Pages publishes (do not edit by hand; it is built from `source/`).
- `source/app/` — the school logic (admissions, students, staff, exams, attendance, timetable, leave, payroll, certificates, messages, fees, library, reports, settings).
- `source/v4/` — the browser layer that talks to Google Drive / Sheets, and `build_v4.py`, which builds `web/`.
- `source/tools-src/` — Reports & Cards tools (report card, progress card, subject analysis …).
- `source/licence/` — the licence server (Apps Script in the owner's account): which schools may use the system.
- `source/parent/` — the parent page (Apps Script).

## Cloudflare Pages settings
Framework preset: None · Build command: (empty) · Build output directory: `web`

`web/config.js` holds the Google Client ID, the restricted API key and the licence address. These are not secrets
(Google accepts them only from smartschoolhub.pages.dev). Never put passwords, tokens or the OAuth Client Secret in this repository.
