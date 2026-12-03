# HAYYIZ — Intellectual Property & Brand Record

## 1. Project Identity

* **Arabic Project / Brand Identity:** حيز
* **Primary Latin Spelling Currently Used by Project:** `Hayyiz`
* **Repository & Technical Identity Variants:**
  * `Hayiz` (Commit author metadata name recorded in Git history; not proof of legal identity)
  * `adawati` (Legacy project/repository naming retained in historical URLs and technical artifacts)
  * `heez` (Technical namespace prefix used in Service Worker cache versioning)
* **GitHub Repository Account:** `hayyze` (technical account associated with this repository; not proof of the legal operator or copyright owner)
* **Public Project References:** `just-C` and `Hayiz` appear in historical repository documentation and commit metadata; neither is treated here as a verified legal identity.
* **Legal Operator Name:** [يُستكمل من المشغّل]
* **Legal Operator Address:** [يُستكمل من المشغّل]
* **Legal Rights Holder / Copyright Owner:** [يُستكمل من مالك الحقوق؛ لا يُستنتج من اسم حساب GitHub]
* **Public Contact Email:** `adawati.support@gmail.com` (Project support contact)
* **Project Description:** A free Arabic student productivity platform with guest-accessible browser tools, optional Supabase accounts and cloud synchronization, a login-gated AI study assistant, Web Push timer notifications, and consent-based optional analytics.
* **Hosted URL:** `https://hayyze.pages.dev/`
* **GitHub Repository:** `hayyze/hayyze.github.io` (URL: `https://github.com/hayyze/hayyze.github.io`)

## 2. Project Scope

Hayyiz is a hybrid, local-first web platform built with HTML, CSS, and JavaScript. Guest tools use browser storage (LocalStorage/IndexedDB); account holders can use Supabase Auth and cloud synchronization for supported data. The deployed platform also contains a login-gated AI assistant, browser Web Push notifications, and optional analytics that load only after user consent. The current age policy reserves accounts, cloud sync, and the AI assistant for people who have completed 18 Hijri years through a self-declaration at registration; it is not an independent age-verification system. The scope below describes features present in the current repository:

* **Daily Summary Dashboard (`index.html`, `summary.js`):** Unified student dashboard integrating focus state, task recommendations, calendar countdowns, and academic goal progress.
* **Focus Engine / Pomodoro Timer (`pomodoro.html`, `pomodoro.js`):** Timestamp-based session focus timer supporting inline duration editing, contextual task linking, streak tracking, and background tab reconciliation.
* **Student Action Engine / Todo List (`todo.html`, `todo.js`):** Priority task management engine with smart task recommendations ("ماذا أفعل الآن؟"), relative due dates, and Pomodoro focus integration.
* **GPA Calculator Hub & Academic Engines (`gpa.html`, `gpa.js`, and 8 grade landing pages):** Academic GPA calculators, What-If scenario modeling, reverse goal optimization, and subject impact analysis across Saudi educational grade levels (first/second/third intermediate, first/second/third secondary, cumulative, and weighted).
* **Student Timeline & Calendar / Calculator (`calculator.html`, `calculator.js`):** Student age calculator, exam countdowns, conflict detection, and event-to-task conversion engine.
* **Free Writing & Canvas Workspace (`draw.html`):** Infinite canvas workspace supporting vector pen strokes, pan/zoom camera matrix transformations, text objects, and passive PDF document import rendered via PDF.js.
* **Notes Engine (`notes.html`, `notes.js`):** Rich local note-taking workspace with real-time draft autosaving and session restoration.
* **Habit Tracker (`habits.html`, `habits.js`):** Student daily habit logging with streak calculation and LocalStorage state persistence.
* **Educational Letter Game (`game.html`, `game.js`, `words.json`):** Vocabulary letter game utilizing a local JSON dictionary.
* **Educational Blog (`blog.html`, `blog-1.html` through `blog-15.html`):** Educational articles on study techniques, time management, and academic strategy.
* **Platform Information Pages:** Founder narrative (`founder.html`), About page (`about.html`), Contact (`contact.html`), Terms of Use (`terms.html`), and Privacy Policy (`privacy.html`).

The current platform does use external services: Supabase Auth and Postgres-backed cloud synchronization; Cloudflare Pages/Functions and Workers AI; Supabase Edge Functions supporting account-linked Web Push operations; Google Analytics 4 only after analytics consent; and optional Google Gemini integration only when its explicit environment flags are enabled. These services are separate from the original Hayyiz source code and brand assets.

## 3. Intellectual Property Ownership

The intellectual property associated with original assets created specifically for Hayyiz encompasses the following categories, subject to applicable copyright law and excluding third-party components detailed in Section 8:

* **Source Code:** Original client-side JavaScript (including `auth-ui.js`, `supabase.js`, `sync.js`, `common.js`, the study tools, and `sw.js`), HTML page templates, custom CSS (`style.css`), Cloudflare Pages Functions (including `functions/api/assistant.js`), Supabase Edge Functions and SQL migrations, and automated Node/browser/database test suites.
* **Original Content:** All Arabic UI text, microcopy, blog articles (`blog-1.html` through `blog-15.html`), founder narrative (`founder.html`), terms and privacy text (`terms.html`, `privacy.html`), structured JSON-LD schemas, and the Arabic vocabulary dictionary (`words.json`).
* **UI/UX and Design:** Visual layout, responsive RTL design, CSS variable themes (dark/light mode logic), component hierarchy, card design system, and custom user interaction patterns.
* **Original Graphics & Brand Assets:** Custom favicons (`favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png`), Apple touch icon (`apple-touch-icon.png`), and PWA icon assets (`android-chrome-192x192.png`, `android-chrome-512x512.png`).
* **Documentation:** `AGENTS.md` instructions, repository documentation, code comments, and this Intellectual Property & Brand Record document (`HAYYIZ-IP-AND-BRAND-RECORD.md`).
* **Other Original Materials:** Proprietary LocalStorage schema keys prefixed with `hayyiz-` (e.g., `hayyiz-todos`, `hayyiz-focus-sessions-log`, `hayyiz-student-exams`) and platform data backup key arrays (`HAYYIZ_BACKUP_KEYS`).

* **Identity completion required:** The legal operator name, operator address, and copyright/rightsholder name remain intentionally blank for completion by the responsible owner. GitHub account names, commit author labels, and repository ownership are technical identifiers and are not treated as proof of legal ownership.*

## 4. Brand Identity

* **Arabic Brand Identity:** **حيز**
* **Primary Latin Spelling Currently Used by Project:** `Hayyiz` (Used across meta tags, page titles, PWA web manifest, and technical documentation)
* **Technical & Repository Variants:**
  * `Hayiz` (Commit author metadata name in repository Git history)
  * `adawati` (Repository directory name and live URL slug)
  * `heez` (Technical namespace prefix used in Service Worker cache versioning strings like `heez-v1.5.2`)
* **Visual Identity & Iconography:**
  * Primary Logo Mark: Graduation cap icon (`fa-solid fa-graduation-cap`).
  * Primary Brand Color: `#4f46e5` (Indigo / primary UI accent color defined in CSS custom properties).
  * Theme Support: Dual light/dark theme system (`theme-light` / `theme-dark`).
* **Slogans / Taglines Observed in Repository:**
  * "حيز — منصة أدوات دراسية للطلاب" (Hayyiz — Student Productivity Tools Platform)
  * "أدوات دراسية مجانية تجمع كل ما يحتاجه الطالب في مكان واحد" (Free study tools bringing together everything a student needs in one place)
  * "حيز واحد للدراسة والتنظيم" (One dedicated space for study and organization)

## 5. Trademark Status

* **Registration Finding:** **No evidence of formal trademark registration for the project was established from the current repository materials.** (لم يتم إثبات تسجيل علامة تجارية للمشروع من مواد المستودع الحالية.)
* **Symbol Usage:** The registered trademark symbol ® is not used in the repository and must not be used unless formal government registration is completed and verified.
* **Public Use & Legal Distinction:** Public deployment or commercial use of the name "حيز" or "Hayyiz" does not automatically create or guarantee formal legal trademark registration.
* **Scope of Document:** This record is an internal documentary reference and does not establish, grant, or certify legal trademark registration or government ownership title.

## 6. First-Use / Priority Evidence

The following chronological timeline documents project events and recorded references to **حيز** based strictly on available Git commit history and repository file artifacts:

| Date & Time (UTC/Local) | Event Description | Evidence / File Path | Git Commit Hash |
| :--- | :--- | :--- | :--- |
| **2026-08-18 17:00:24 UTC** | Earliest verified repository record currently identified in the available Git history, establishing the full Hayyiz student ecosystem integration with web manifest and terms. | `index.html`, `manifest.webmanifest`, `terms.html`, `about.html` | `3444247` |
| **2026-08-18 18:19:39 UTC** | Dashboard and task number calculation refinements across `summary.js`. | `summary.js`, `style.css` | `0b000cf` |
| **2026-08-18 22:26:31 +0300** | Commit with commit author identity `Hayiz`, recording early maintenance commit. | Git commit metadata | `3272736` |
| **2026-08-20 01:23:32 UTC** | FOUC (Flash of Unstyled Content) dark theme initialization fix in `<head>`. | HTML page headers | `98c58a9` |
| **2026-08-20 18:38:13 UTC** | Addition of Student Calculator tool for age calculation and exam countdowns. | `calculator.html`, `calculator.js` | `ea0f9af` |
| **2026-08-21 19:27:55 UTC** | Passive PDF import feature addition to free writing workspace in `draw.html`. | `draw.html` | `74ae185` |
| **2026-08-22 04:18:47 UTC** | GPA calculator ecosystem restructuring and multi-grade landing pages completion. | `gpa.html`, grade HTML files, `gpa.js` | `a4b1cbd` |
| **2026-08-22 05:45:20 UTC** | Implementation of reverse GPA goal optimization and subject impact analysis. | `gpa.js`, `test-gpa.js` | `8cc3a91` |
| **2026-08-22 07:14:35 UTC** | Elevation of Student Calendar to interactive Student Timeline product. | `calculator.html`, `calculator.js` | `0e441cb` |
| **2026-08-22 08:30:21 UTC** | Todo list transformation into integrated Student Action Engine with hero cards. | `todo.html`, `todo.js` | `5c5a388` |
| **2026-08-22 08:57:00 UTC** | Focus Engine timestamp reconciliation overhaul for background session durability. | `pomodoro.js`, `test-regression.js` | `9f320a7` |
| **2026-08-23 00:36:33 UTC** | On-demand lazy loading optimization for PDF.js assets (`pdf.min.js`, `pdf.worker.min.js`). | `draw.html`, `sw.js` | `34acae9` |
| **2026-08-23 10:27:39 UTC** | Final SEO optimizations and JSON-LD structured data refinement across platform pages. | Platform HTML pages | `1597ed0` |
| **2026-08-24 03:48:12 +0300** | Recent commit with author identity `Hayiz` fixing Pomodoro timing logic. | `pomodoro.js` | `c33c649` |

*Note: This repository timeline proves the existence of relevant project records at these dates within Git history, but does not independently establish the absolute first-ever use of the mark in the real world or constitute formal trademark registration.*

## 7. Evidence Inventory

| Evidence Item | Date | Source | What It Proves | Strength Evaluation |
| :--- | :--- | :--- | :--- | :--- |
| **Git Commit Log (`3444247` to `c33c649`)** | Aug 18–24, 2026 | Repository Git history | Proves directly observable repository history, commit timestamps, and file additions. | **Strong** (as internal repository record) |
| **PWA Web Manifest (`manifest.webmanifest`)** | Aug 18, 2026 | Repository root file | Corroborates project name ("حيز"), short name, description, and PWA metadata configuration. | **Moderate** (corroborates project identity) |
| **Terms of Use (`terms.html`)** | Aug 2026 | Repository file content | Corroborates public terms dated "أغسطس 2026", public support email `adawati.support@gmail.com`, and IP rights assertions. | **Moderate** (corroborates public usage) |
| **Founder Story (`founder.html`)** | Aug 2026 | Repository file content | Corroborates narrative origin of "حيز", explanation of name choice, and public developer username `just-C`. | **Moderate** (corroborates brand narrative) |
| **Service Worker Cache Namespace (`sw.js`)** | Aug 18–24, 2026 | `sw.js` code | Proves technical cache versioning string `heez-v1.5.2` and offline asset caching implementation. | **Strong** (as observable technical code record) |
| **Trademark Registration Certificate** | N/A | None in repository | Confirms absence of official registered trademark certificate or legal registration documents within the repository. | **Not Evidence of Trademark Registration** |

## 8. Third-Party Components & Services

The Hayyiz platform incorporates third-party software libraries and external services. These are kept distinct from original project assets:

### Software Libraries
* **Font Awesome Free (v6.4.0):** User interface icons loaded via Cloudflare CDN (`cdnjs.cloudflare.com`). Licensed under CC BY 4.0 (Icons), SIL OFL 1.1 (Fonts), and MIT License (Code).
* **Google Fonts — Cairo Font Family:** Primary typography loaded via Google Fonts API (`fonts.googleapis.com`). Licensed under SIL Open Font License, Version 1.1.
* **PDF.js (Mozilla):** The online PDF parser is pinned to `pdfjs-dist` v6.4.299 (`pdf.mjs` / `pdf.worker.mjs`) from jsDelivr. The repository retains a v3.11.174 local fallback for offline operation; `draw.html` explicitly disables eval and PDF scripting when invoking either runtime. Licensed under Apache License, Version 2.0.

### External Third-Party Services
* **Supabase Auth and Postgres:** Authentication and cloud database services used for accounts and supported-data synchronization. The privacy notice identifies the current database region as Tokyo, Japan.
* **Cloudflare Pages / Pages Functions / Workers AI:** Website hosting, server-side assistant endpoint, and the currently implemented AI provider.
* **Supabase Edge Functions and Web Push:** Server-side account deletion and push-subscription operations; browser push delivery uses the Web Push infrastructure associated with each subscription endpoint.
* **Google Analytics 4 & Google Tag Manager (`gtag.js`):** Optional website analytics, loaded only after the visitor grants analytics consent (`G-F94Z3H2D3S`).
* **Google Gemini:** An optional external AI provider. Source code requires both `GEMINI_ENABLED` and `GEMINI_ALLOW_EXTERNAL_PROVIDER` to equal `true`; it is not the default provider.

## 9. Usage Restrictions

* **Public Repository Access:** The repository is publicly viewable on GitHub. Public viewability does not in itself grant a broad copyright license or permission to copy, redistribute, or create derivative works.
* **Proprietary Status:** Original project code, assets, and materials are proprietary ("All Rights Reserved") under applicable copyright law.
* **Terms of Use Reference:** Permitted end-user interaction with the website and tools is governed by `terms.html`. Section 8 of `terms.html` explicitly reserves rights to original software, design, content, and branding.

## 10. Website Terms & Privacy

The hosted platform's public interaction terms and privacy policies are defined in two primary root files:

* **`terms.html` (Terms of Use / شروط الاستخدام):** Defines permitted use, the 18+ eligibility condition for accounts/synchronization/AI assistant, AI-response limitations, applicable Saudi law, and the competent Saudi judicial system without naming a specific court.
* **`privacy.html` (Privacy Policy / سياسة الخصوصية):** Describes guest-local browser storage, Supabase accounts and supported cloud synchronization, AI processing, Web Push, optional consent-based analytics, data rights and the 18+ self-declaration policy.

These documents govern end-user website interaction, while standard copyright law governs source code rights and distribution.

## 11. Unauthorized Use Notice

Public access to this repository does **not** grant authorization to:

1. Copy, clone, modify, or redistribute source code or platform design for commercial or non-commercial public deployment without explicit permission from the rights holder.
2. Rebrand, white-label, or repackage Hayyiz tools under another project or brand name.
3. Extract original blog articles or UI copy for republication as third-party original work.

Third-party software components used in the repository remain bound by their respective upstream licenses (MIT, SIL OFL 1.1, Apache 2.0).

## 12. Trademark Monitoring

For internal project maintenance, recommended monitoring areas include:

* **Confusingly Similar Brand Names or Domains:** Usage of "حيز" or "Hayyiz" in combination with student tools or academic calculators in target educational markets.
* **Unauthorized Clones & White-Label Deployments:** Automated or manual repository clones deployed publicly without authorization.
* **Trademark Application Filings:** Future national trademark filings in relevant jurisdictions (e.g., SAIP in Saudi Arabia) should formal registration be pursued.

*Note: This monitoring strategy is an internal recommendation and does not constitute formal legal enforcement.*

## 13. Disclaimer

**DISCLAIMER:** This document (`HAYYIZ-IP-AND-BRAND-RECORD.md`) is an internal documentary record created to summarize project history, brand references, and copyright categories based on available repository evidence. It **does not** constitute formal legal advice, a legal opinion, or a substitute for formal trademark registration with official government authorities (such as SAIP). For legal registration or enforcement, consult a qualified intellectual property attorney.

## 14. Document Metadata

* **Document Name:** HAYYIZ — Intellectual Property & Brand Record
* **Project Name:** حيز (Hayyiz)
* **Initial Creation Date:** 2026-08-24
* **Last Reviewed Date:** 2026-12-03
* **Repository:** `hayyze/hayyze.github.io`
* **Document Purpose:** Internal documentary reference for brand identity, priority evidence, IP ownership categories, and third-party asset attribution.
* **Document Status:** Active Internal Record
