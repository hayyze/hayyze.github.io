# Hayyiz usage analytics

When enabled, the collector is designed to write daily aggregate counters only to Cloudflare D1. It is currently disabled and does not write any data. It does not store raw event rows, account IDs, visitor IDs, IP addresses, user agents, referrers, query strings, task text, note text, grades, or assistant prompts.

The aggregate table is keyed by UTC day, allowlisted page path, and allowlisted event name. Page time is accumulated in visible, active 15-second chunks. The collector attempts to delete aggregates older than 90 days in the same D1 batch as each accepted event. This is request-triggered cleanup, not a scheduled job, so old rows may remain until the next accepted event.

The browser loads usage-analytics.js only after the existing analytics opt-in is granted. DNT and Global Privacy Control suppress collection. Google Analytics remains a separate third-party integration and continues to follow the visitor's existing consent choice. The first-party collector is currently paused: POST /api/analytics/collect returns HTTP 503 without reading the request body or writing to D1. No first-party usage events are currently stored.

The noindex dashboard at /analytics-dashboard.html retrieves reports only through the server-side admin-token check. The token is kept in page memory only and is not written to localStorage or sessionStorage; it must be entered again after reloading the page. The dashboard page shell is publicly reachable, but report data is not returned without the valid admin token. Rotate ANALYTICS_ADMIN_TOKEN in Cloudflare Pages settings if exposed.

Events: page_view, page_time, pomodoro_start, pomodoro_complete, task_create, task_complete, note_save, study_plan_export, gpa_calculate, drawing_export, habit_create, calendar_event_create.

Some actions require application hooks and may initially undercount until their relevant UI logic emits them. Do not infer student outcomes from these events.