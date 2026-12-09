function validateExistingSheet_(name, headers) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet || !headers || !headers.length || sheet.getLastRow() === 0) return;
  const current = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (current.join('|') !== headers.join('|')) {
    throw new Error('Header/schema mismatch in ' + name + '. No data was cleared; make a backup and resolve the schema manually.');
  }
}

function ensureSheet_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (headers && headers.length) {
    validateExistingSheet_(name, headers);
    if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function setupWorkbook() {
  // Check every existing source sheet before creating or modifying anything.
  [[WORKFLOW.sheets.requests, WORKFLOW.requestHeaders],
    [WORKFLOW.sheets.config, WORKFLOW.configHeaders],
    [WORKFLOW.sheets.audit, WORKFLOW.auditHeaders],
    [WORKFLOW.sheets.errors, WORKFLOW.errorHeaders]].forEach(function(spec) {
    validateExistingSheet_(spec[0], spec[1]);
  });
  ensureSheet_(WORKFLOW.sheets.requests, WORKFLOW.requestHeaders);
  const configSheet = ensureSheet_(WORKFLOW.sheets.config, WORKFLOW.configHeaders);
  ensureSheet_(WORKFLOW.sheets.audit, WORKFLOW.auditHeaders);
  ensureSheet_(WORKFLOW.sheets.dashboard, []);
  ensureSheet_(WORKFLOW.sheets.errors, WORKFLOW.errorHeaders);

  if (configSheet.getLastRow() === 1) {
    configSheet.getRange(2, 1, 10, 3).setValues([
      ['SLA', 'Low', '72'], ['SLA', 'Normal', '48'], ['SLA', 'High', '24'], ['SLA', 'Urgent', '8'],
      ['OWNER', 'Finance', 'finance@example.com'], ['OWNER', 'Operations', 'operations@example.com'],
      ['OWNER', 'DEFAULT', 'admin@example.com'], ['SETTING', 'notifications_enabled', 'false'], ['SETTING', 'due_soon_hours', '4'],
      ['SETTING', 'overdue_digest_interval_hours', '24']
    ]);
  }

  formatRequestsSheet_();
  refreshDashboard();
  SpreadsheetApp.getActive().toast('Workflow sheets are ready.');
}

function formatRequestsSheet_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(WORKFLOW.sheets.requests);
  const statusRule = SpreadsheetApp.newDataValidation().requireValueInList(['New', 'In Progress', 'Waiting', 'Completed', 'Cancelled'], true).setAllowInvalid(false).build();
  sheet.getRange(2, WORKFLOW.statusColumn, Math.max(sheet.getMaxRows() - 1, 1), 1).setDataValidation(statusRule);
}

function installWorkflowTriggers() {
  const spreadsheet = SpreadsheetApp.getActive();
  ScriptApp.getProjectTriggers().forEach(function(trigger) {
    if (['handleFormSubmit', 'handleRequestEdit', 'checkSlaStatuses'].indexOf(trigger.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(trigger);
  });
  ScriptApp.newTrigger('handleFormSubmit').forSpreadsheet(spreadsheet).onFormSubmit().create();
  ScriptApp.newTrigger('handleRequestEdit').forSpreadsheet(spreadsheet).onEdit().create();
  ScriptApp.newTrigger('checkSlaStatuses').timeBased().everyHours(1).create();
  SpreadsheetApp.getActive().toast('Workflow triggers installed.');
}
