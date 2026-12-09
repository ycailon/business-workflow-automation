# Case study: Controlled request intake and SLA reporting in Google Sheets

**Independent portfolio demonstration · Google Sheets · Apps Script · JavaScript · workflow automation**

> This is an independently developed reference implementation tested with fictional requests. It is **not a commissioned engagement** and has not been deployed to a production Google Workspace, measured for time savings, or reviewed for compliance. All names and owner addresses used in the demonstration are invented.

## Business situation

A finance or operations team may receive requests through a Google Form or shared spreadsheet. Without guardrails, assignments and dates depend on manual review, multiple users edit statuses inconsistently, and important exceptions get buried in the sheet. Once email alerts are enabled, the same overdue item may generate another email every hour.

## Proposed solution

Keep Sheets as the operator interface while separating core workflow decisions into reusable Apps Script functions. Intake normalizes request data, assigns a daily unique ID using a lock, routes it to an owner from configuration, computes elapsed-hour SLAs, and stores a structured Requests row. Edit triggers enforce allowed status transitions and append an audit entry. An hourly monitor recalculates SLA state and, if explicitly enabled, groups overdue items into throttled owner digests.

[Architecture](architecture.md) · [Rule implementation](../src/Core.gs) · [Local test guide](local-testing.md)

## Reproducible proof of work

Run these commands at the project root:

```bash
npm run check
```

The local generator uses a mocked spreadsheet and the actual Apps Script business rules. A fixed **2026-10-08 13:00 UTC** reference time ensures charts never change as the real clock advances.

| Synthetic demonstration outcome | Requests |
| --- | ---: |
| Total requests | 6 |
| Open requests | 4 |
| Completed requests | 1 |
| Cancelled requests | 1 |
| Overdue requests | 2 |
| Due-soon requests | 1 |
| Invalid SLA/status flags | 0 |

![Synthetic request workflow dashboard](assets/workflow-dashboard-synthetic.svg)

![Synthetic SLA health summary](assets/sla-health-synthetic.svg)

![Synthetic assignment by owner](assets/owner-routing-synthetic.svg)

The complete [machine-verifiable synthetic summary](../examples/demo_workflow_summary.json) includes each fictional request's owner, priority, state and due date. Nothing in the chart is a measured outcome for a real company.

## Engineering and governance decisions

- **Data safety:** setup checks existing headers and fails visibly instead of clearing operational sheets with unknown schemas. The Dashboard tab remains generated/rebuilt, by design.
- **Reconciliation of events:** request creation and accepted status changes are audited. Bulk pastes touching the Status column are restored from the audit trail if reliable history is available.
- **Concurrency:** `LockService` protects request number allocation, and the displayed ID and sequence counter use the same script time zone.
- **Configuration quality:** invalid SLA values are rejected and invalid dates/statuses are flagged rather than being represented as healthy work.
- **Notification safety:** notifications start disabled; owner-specific digest state reduces repeated emails for unchanged overdue sets and can alert early for newly overdue items.
- **Testability:** the Node.js harness runs pure logic and mocked Google services without connecting to a real account.

## Potential client engagement deliverables

An authorized implementation could include requirements interviews, a documented workbook schema, form mapping, SLA configuration, owner routing, trigger setup, test cases, operator documentation, exception recovery procedures, and a short supervised pilot. Any recurring billing, business-hours calendars, CRM integrations, permissions, and privacy obligations would be scoped separately.

## What is *not* proven

The local mocks do **not** validate real Google Apps Script permissions, trigger payloads, Sheet protections, email quotas, OAuth, runtime restrictions, performance under concurrent users, or real-world timing guarantees. A real installation requires a test workbook and explicit review before production deployment. No real emails were sent and no Google Sheets were modified as part of preparing this case study.

**Project:** [Business Workflow Automation](https://github.com/ycailon/business-workflow-automation)
