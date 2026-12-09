# Local-only testing and portfolio verification

This repository's validation does **not** require GitHub Actions, a billing method, a Google account, `clasp`, or email access.

## Requirements

- Node.js 18+ and npm, with no additional npm packages.
- A local checkout or extracted copy of this repository.

From the repository root:

```powershell
npm test
npm run demo:verify
```

Or, in one command:

```powershell
npm run check
```

### Test layers

| Command / file | What it covers |
| --- | --- |
| `tests/run-tests.js` | Original pure Core.gs rules |
| `tests/test-integrations.js` | Mocked Google Sheet/Properties/Lock/Mail/Session behaviors |
| `tests/test-portfolio-assets.js` | Synthetic counts, exact file output, SVG disclosures, V8 source parsing |
| `scripts/build_portfolio_preview.js --verify` | Re-run demo and compare all four published synthetic artifacts byte-for-byte |

The `tests/mock-apps-script.js` module supplies **lightweight local mocks**. They simulate relevant methods but cannot prove behavior of real Google-hosted triggers, API permissions, mail quotas, concurrent executions, security policy, or user collaboration.

## Regenerate the public charts intentionally

```powershell
npm run demo:write
npm run check
```

Review the resulting changes to `examples/demo_workflow_summary.json` and the three SVGs before committing. All values are generated from the synthetic fixture and a pinned reference clock, not from production data.

## Operational safety

- These commands never call live Google APIs or email services.
- Owner addresses in the examples use fictional `example.com` domains.
- `notifications_enabled` remains false in the generated config.
- **Do not run** `installWorkflowTriggers()` against a real spreadsheet as part of local-only verification.
- For a live trial, create a new spreadsheet, keep notifications off, review the full setup guide and test with authorized users.

## Limitations

The file-level and local mock checks do not establish production readiness. Google Apps Script-specific behavior must be confirmed in an isolated test workbook before deploying any changes to existing operational workbooks.
