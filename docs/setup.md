# Google Sheets / Apps Script installation (manual and optional)

> **Do not apply this project blindly to an existing operational workbook.** Use a new blank sheet or make a complete backup first. The local portfolio build never deploys to Google Workspace.

1. Create a new blank Google Sheet, or back up the workbook you intend to use.
2. Open **Extensions → Apps Script**.
3. Add each `.gs` file from `src/` and set the manifest from `src/appsscript.json`.
4. Run `setupWorkbook()` once and approve the actual required permissions.
5. The setup checks existing `Requests`, `Config`, `Audit_Log`, and `Errors` headers before modifying any operational tabs. **It throws an actionable error on mismatch and never clears such tabs.** The `Dashboard` tab is generated and is intentionally rebuilt.
6. Update `Config` owner routing to *authorized real recipients*. Keep `notifications_enabled` set to `false` while testing.
7. Review SLA hours (positive numbers), `due_soon_hours` (nonnegative) and optional `overdue_digest_interval_hours` (at least 1; default 24). Existing configuration without the latter setting uses the default.
8. Run `seedDemoData()` if you want sample fictional requests. This **adds rows each time**; do not run repeatedly in production.
9. Test an allowed and rejected status change. Inspect `Requests`, `Audit_Log`, `Dashboard`, and `Errors`.
10. Run `installWorkflowTriggers()` **only after** reviewing the generated workbook and authorizations. It recreates form-submit, edit, and hourly SLA triggers; take care when replacing an existing trigger setup.
11. Enable notifications only after confirming routing, recipients, quotas, and message content.

## Bulk-edit protection and audit history

Only single-cell status transitions can be authorized through an edit event. A paste that touches multiple status cells is restored using the last accepted state recorded in `Audit_Log`. If a request lacks audit history, the handler logs a manual-recovery warning rather than guessing its previous state. Protect the audit log with appropriate Sheets permissions for real use; the prototype does not implement role-based access controls.

## ID format and SLAs

The script manifest uses `Asia/Manila`. Both the date embedded in the request ID and the counter's daily key use the configured script time zone. A lost row insertion can cause a skipped counter value but should not cause duplicate sequence numbers. SLA calculations measure elapsed hours, not staffed business hours.

## Using clasp

You can copy `.clasp.example.json` to `.clasp.json`, specify a Google Apps Script project ID, install `@google/clasp`, authenticate, and manually run `clasp push`/`pull`. These operations can modify a real Apps Script project and were **not** performed in this portfolio improvement.
