# Architecture

```mermaid
flowchart LR
    A[Linked Google Form] --> B[Installable submit trigger]
    B --> C[Normalize + route]
    C --> D[Local-day ID under LockService]
    D --> E[(Requests sheet)]
    F[Status edit] --> G{Audit-backed validation}
    G -->|Accepted| E
    G -->|Rejected or bulk paste| H[Restore or log manual recovery]
    E --> I[Dashboard]
    E --> J[Hourly SLA monitor]
    J --> K[Status + exception classification]
    J --> L[Optional throttled owner digest]
    C --> M[Audit_Log]
    G --> M
    N[Config] --> C
    N --> J
```

The spreadsheet is the operator-facing system. `Core.gs` contains pure business rules used both by Apps Script and by Node.js tests. `Config` stores SLA and routing settings; `Audit_Log` records accepted state transitions; `Errors` exposes failures; Script Properties hold daily counters and per-owner digest state. The dashboard is generated, and the optional email path is disabled by default.

The [synthetic portfolio generator](../scripts/build_portfolio_preview.js) is **not** a live Google Apps Script app. It executes the same business rules against mocked services with fixed-date sample requests; assets can be verified offline by running `npm run demo:verify`.
