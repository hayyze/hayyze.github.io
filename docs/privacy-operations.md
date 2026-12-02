# Hayyiz privacy operations checklist

This is an internal operating checklist. It is not a public policy and does not replace a Saudi legal review.

## Outstanding controller details
- Publish the operator's full legal name and official address in `privacy.html`. The public project name and support email alone do not fully identify the data controller.
- Determine whether the operator must register or appoint a representative/data protection officer under the applicable rules. Record the conclusion and its basis.
- Maintain a current inventory of processing purposes, data categories, systems, recipients, legal bases, and retention periods.

## Data-subject requests
Use `adawati.support@gmail.com` as the intake channel.
1. Record the date, account email, request type, identity/guardian verification performed, assigned owner, due date, actions, and closure date. Never record passwords or full access tokens.
2. Acknowledge the request. Respond without delay and within 30 days. Where the regulatory extension conditions apply, notify the requester in advance, explain why, and record the extension (up to a further 30 days).
3. Verify identity proportionately before disclosure, correction, or destruction. If a guardian acts for a person lacking legal capacity, verify the guardian's authority using the minimum necessary evidence.
4. For access/copy requests, use the account export and separately check account profile, workspace and push data. Remove third-party personal data from the response.
5. For destruction requests, assess statutory retention exceptions. Use the account-deletion flow for account data; handle any residual provider data or legal hold separately. Record what was deleted, what remains, why, and the expected deletion date.

## Retention and deletion
- Synchronized item content: delete immediately when the user deletes the item locally from the product's active dataset; the sync tombstone keeps the original payload for no more than 30 days, then the scheduled hourly purge replaces it with a minimal identifier marker.
- Minimal tombstones: retain while the account is active only to prevent offline devices from resurrecting deleted items; account deletion cascades these markers.
- Account data and linked push subscriptions: remove when account deletion completes, subject to documented legal exceptions.
- Web Push jobs: terminal jobs are removed by the existing 30-day maintenance job. Device subscriptions must be removed when the user unsubscribes or the account is deleted.
- Local browser data and exported backup files: the user must clear each device and each separately saved export; server-side deletion cannot remotely erase an offline browser or a downloaded copy.
- Provider backups and infrastructure logs: obtain the providers' actual retention commitments and include them in the inventory; do not promise a deletion period that the provider has not contractually confirmed.

## International transfers and processors
Before treating international transfers as compliant, complete and retain:
- Data-flow mapping for Supabase (database region currently Tokyo, Japan), Cloudflare (Pages, Functions and AI), Google (Gemini, Analytics and Fonts), and cdnjs.
- Each provider's DPA/processor terms, subprocessor list, data location and onward-transfer terms.
- The required transfer risk assessment and applicable approved safeguards/standard contractual clauses. Minimize the fields sent to each provider.
- A review when a provider, region, service plan, or processing purpose changes.

## Students and legal capacity
The sign-up acknowledgement is not a substitute for verifying a legal guardian's authority where guardian consent is legally required. Define an age/capacity handling flow before making claims that guardian consent is verified. Do not collect identity documents unless necessary; if collected, define secure storage, access, and deletion rules first.

## Incidents
Maintain a written personal-data-breach response path: detect and contain, preserve relevant evidence, assess impact and affected persons, determine whether regulator/data-subject notification is required and within what deadline, document decisions, and track remediation. Do not wait for a user complaint before assessing a suspected breach.

## Release checklist
- Apply migration `20261202080000_privacy_data_rights.sql`.
- Deploy Edge Function `hayyiz-delete-account` with platform JWT verification disabled only because the handler performs its own `auth.getUser()` bearer-token validation, recent-authentication check, origin check, and explicit confirmation; keep the secret key server-side.
- Deploy updated `hayyiz-web-push` with JWT verification disabled because guest subscriptions are supported; the handler validates any optional user bearer token itself and requires the unguessable dispatch token for cron execution.
- Run `node test-privacy-controls.js`, existing auth, sync, backup, and Web Push tests.
- Verify one account deletion in a controlled test account, including shared-workspace protection, current-device local storage, IndexedDB PDFs, linked push subscription, refresh-token invalidation, and request/retention logging.
