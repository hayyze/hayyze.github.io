# Hayyiz usage analytics

The collector writes daily aggregate counters only to Cloudflare D1. It does not store raw event rows, account IDs, visitor IDs, IP addresses, user agents, referrers, query strings, task text, note text, grades, or assistant prompts.

The aggregate table is keyed by UTC day, allowlisted page path, and allowlisted event name. Page time is accumulated in visible, active 15-second chunks. Aggregates currently have no automatic deletion job; configure and document a retention period before production launch.

The browser loads usage-analytics.js only after the existing analytics opt-in is granted. DNT and Global Privacy Control suppress collection. The collector accepts same-origin POST requests only from Hayyiz Pages hosts and validates page, event, and duration against allowlists.

The noindex dashboard at /analytics-dashboard.html uses an admin token stored in sessionStorage for the current tab session. Rotate ANALYTICS_ADMIN_TOKEN in Cloudflare Pages settings if exposed.

Events: page_view, page_time, pomodoro_start, pomodoro_complete, task_create, task_complete, note_save, study_plan_export, gpa_calculate, pdf_export, habit_create, calendar_event_create.

Some actions require application hooks and may initially undercount until their relevant UI logic emits them. Do not infer student outcomes from these events.