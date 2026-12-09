# Workbook schema

## Requests

Operational queue with: Request ID, Submitted At, Requester Name, Requester Email, Request Type, Priority, Owner, Status, Due At, SLA Status, Completed At, Notes, and Last Updated.

Allowed `Status` values: New, In Progress, Waiting, Completed, Cancelled.

`SLA Status` values include On Track, Due Soon, Overdue, Completed and Cancelled. Invalid date, configuration, or status values are explicitly flagged as Invalid Due Date, Invalid SLA, or Invalid Status rather than silently being treated as On Track.

## Config

Three-column configuration: `Type | Key | Value`.

- `SLA | <priority> | <elapsed hours>`; positive finite numeric hours are required.
- `OWNER | <request type> | <owner email>`; falls back to `OWNER | DEFAULT`.
- `SETTING | notifications_enabled | false` by default; true opts in to mail.
- `SETTING | due_soon_hours | 4` by default; zero is allowed.
- `SETTING | overdue_digest_interval_hours | 24` by default; minimum 1 hour.

Existing Config sheets do not need the last row to function; the code defaults to 24 hours. `setupWorkbook()` never rewrites a populated Config sheet.

## Audit_Log

Fields: timestamp, request ID, event, previous value, new value, and actor. Records `request_created` and `status_changed` events. The latest accepted status is used to reject or restore unsafe Sheet edits; protect this tab in a live environment.

## Dashboard

Generated counts: Total Requests, Open Requests, Completed, Overdue, Due Soon, and Invalid SLA / Status. This tab **is intentionally cleared and rebuilt** when refreshed; do not store independent operational data here.

## Errors

Fields: timestamp, function, error, stack. Handler failures and bulk status edits without sufficient audit history appear here for manual recovery.

## Script Properties

Stores daily request sequence keys `request_sequence_yyyyMMdd`, plus per-owner overdue digest fingerprints/timestamps. A live deployment needs a retention and configuration plan; current property growth is not automatically maintained or bounded.
