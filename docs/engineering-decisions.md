# Engineering decisions

## Installable triggers

Form submission, editing and hourly SLA monitoring use installable triggers because they can authorize services that simple triggers cannot. `installWorkflowTriggers()` is intentionally a separate manual action, not part of local setup or testing.

## Script Properties for counters, not hidden cells

Daily request-number state is kept in script properties instead of user-editable cells. `LockService.getScriptLock()` serializes sequence allocation. The ID date and property key use the **same configured script time zone**, eliminating a midnight rollover inconsistency between UTC and Asia/Manila. This does not imply exactly-once intake: a failed append can leave an ID gap.

## Setup fails safely

A prior version could call `.clear()` on Requests, Config, Audit_Log or Errors when headers were unexpected. Setup now preflights all existing operational tab schemas and throws rather than modifying the mismatched sheet. Dashboard is a generated view and is still cleared/rebuilt as designed.

## Status transitions use a strict parser

A separate `parseStatus` function returns `null` for unknown statuses. `normalizeStatus` keeps its original default-to-New behavior for request defaults. Edit authorization never uses that fallback. Audit entries are used to validate accepted transitions and to restore bulk pastes that do not provide reliable old values. If historical audit state is missing, recovery must be manual and is logged.

## SLA values and exceptions are explicit

Positive finite elapsed hours are required for SLAs. Due-soon hours can be zero. Invalid due dates or unknown workflow states produce visible SLA classifications instead of being labeled On Track. Production business-day/holiday calendars remain outside scope.

## Notifications are opt-in and throttled

No owner or overdue email is sent until explicitly enabled. Digest state is stored per owner in Script Properties after a successful send. An identical overdue set is sent no more frequently than its configured interval (24 hours by default), while a newly overdue request changes the fingerprint and can trigger an earlier digest. This is **local design validation**, not a guarantee of actual Google mail quotas or delivery.

## Build public examples from business logic

The Node.js simulator loads actual Apps Script rules into a V8 context and uses deterministic mocked Sheets/Services. The generated charts and JSON are marked synthetic and are verified byte-for-byte against the same inputs. They are not screenshots or load-test measurements.
