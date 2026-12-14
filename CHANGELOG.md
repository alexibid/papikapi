## 0.9.2 (2026-12-14)

### 🐛 Bug Fixes

- **papikapi:** use a free port for e2e and remove internal product notes (0bc2718)

## 0.1.29 (2026-12-14)

### 🐛 Bug Fixes

- **papikapi:** drop old product docs and run e2e on a free port (34a1c7a)

## 0.1.28 (2026-12-13)

### 🐛 Bug Fixes

- **papikapi:** pass the adult area gate in e2e journeys (e6d9d42)

### 🚀 Features

- **papikapi:** add parent lock, credits, privacy consent and drive progress sync (3813be7)

## 0.1.26 (2026-12-10)

### 🐛 Bug Fixes

- **papikapi:** center mobile frame and style phone border (61b0c16)

## 0.1.25 (2026-12-10)

### 🐛 Bug Fixes

- **papikapi:** resolve figure assets through a strategy and frame the app to a phone size (e6027fc)

## 0.1.23 (2026-12-09)

### 🐛 Bug Fixes

- **papikapi:** build the points store initial state after clearing storage in its spec (89ce200)

## 0.1.22 (2026-11-29)

### 🐛 Bug Fixes

- **papikapi:** fix storybook navigation, story imports and tsconfig (2a280ed)

## 0.1.21 (2026-11-28)

### 🐛 Bug Fixes

- **papikapi:** load assembly plans only from the api endpoint and fix toggle labels (b4a4ef2)

## 0.1.20 (2026-11-18)

### 🐛 Bug Fixes

- **papikapi:** mock studio services in journeys and fix nested interactive roles (623a924)
- **papikapi:** resolve onboarding lint errors and unused test vars (0d295a8)
- **papikapi:** migrate legacy figure ids and stabilize preview thumbnails (a0b9904)
- **papikapi:** make stage interactive, bleed scenery to screen, and link favicons (6f5dcfb)
- **papikapi:** preserve full english figure names and translate voice prompts (71accdc)
- **papikapi:** sync ngrx points with credit pool and stage completion (ff5f222)
- **papikapi:** update assembly director, model creation loader, and backoffice suite (3be4971)
- **papikapi:** sync figure progression with points economy and dynamic shelf (ccb5cf3)

### 🚀 Features

- **papikapi:** add voice diary scoring flow and home integration (d939851)
- **papikapi:** bridge figure models and pdfs to papikapi-api backend (f355b87)
- **papikapi:** add multi-child profiles with per-child progress and child switcher ui (733d1ac)

## 0.1.16 (2026-10-12)

### 🐛 Bug Fixes

- **papikapi:** prioritize local studio assets and isolate figure in 3d stage (c55b12e)

## 0.1.15 (2026-10-11)

### 🐛 Bug Fixes

- **papikapi:** use the local studio only in development and stop contacting localhost in production (d3f4534)

## 0.1.14 (2026-10-11)

### 🚀 Features

- **papikapi:** load figures from a static assets site and open pdfs through the drive viewer (5bc8ad4)
- **papikapi:** load figures from a static assets site and open pdfs through the drive viewer (b5530e8)

## 0.1.13 (2026-10-11)

### 🐛 Bug Fixes

- **papikapi:** revert the drive figures loading and the delivery of its api key (840caf5)

## 0.1.12 (2026-10-11)

### 🚀 Features

- **papikapi:** read the drive api key from .env through a runtime app-env.json file (d0f42b4)

## 0.1.11 (2026-10-10)

### 🐛 Bug Fixes

- **papikapi:** read drive figures through the drive api with a key because direct links block browsers (52eaf6c)

## 0.1.10 (2026-10-10)

### 🚀 Features

- **papikapi:** read figures from the public drive folder by file id (7c19d6f)

## 0.1.9 (2026-10-10)

### 🚀 Features

- **papikapi:** load figures from a public google drive folder and bundle only the t-rex (260ac0f)

## 0.1.8 (2026-10-10)

### 🐛 Bug Fixes

- **papikapi:** stub the creator service in unit tests and update journeys to the 3d stage and parent gate (15e7a6f)
- **papikapi:** rename camila to papikapi in native configs and ship figures in production (60cbc31)
- **papikapi:** restyle home to papercraft style with cut-out stickers and canvas-fitted 3D camera (0d9b225)

### 🚀 Features

- **papikapi:** add pick editor modal and dynamic 3d stage reconstruction (daf3fc0)
- **papikapi:** add model creator with parental gate, live creation loader and pdf viewer (d6e81ad)

## 0.1.6 (2026-09-28)

### 🐛 Bug Fixes

- **papikapi:** rename camila references to papikapi across app, docs and e2e (5d937ec)
- **papikapi:** rename Nx project and package to papikapi (9317d7d)
- **camila:** add android release signing config and document kirigami-studio in the PRD (7505218)

## 0.1.4 (2026-09-05)

### 🐛 Bug Fixes

- **papikapi:** remove unused composer import in journey spec (d844734)
- **papikapi:** correct static file path to production build output (78cbe4d)
- **papikapi:** sync diary composer state and align chip selectors in e2e specs (4abb578)

### 🚀 Features

- **papikapi:** bring the mvp application into main (4598a9f)
- **workspace:** add papikapi, the paper reward app for families (d80df96)

## 0.1.2 (2026-09-04)

This was a version bump only for papikapi to align it with other projects, there were no code changes.

## 0.1.1 (2026-09-04)

### 🚀 Features

- **release:** configure independent package versioning and multi-project release workflows ([cdec9e8](https://github.com/alexibid/ibid-workspace/commit/cdec9e8))

### ❤️ Thank You

- alexibid @alexibid