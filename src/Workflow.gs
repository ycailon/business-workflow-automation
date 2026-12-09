function nextRequestId_(timestamp) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const properties = PropertiesService.getScriptProperties();
    const date = Utilities.formatDate(new Date(timestamp), Session.getScriptTimeZone(), 'yyyyMMdd');
    const propertyKey = 'request_sequence_' + date;
    const next = Number(properties.getProperty(propertyKey) || '0') + 1;
    properties.setProperty(propertyKey, String(next));
    return makeRequestId(timestamp, next, date);
  } finally {
    lock.releaseLock();
  }
}

function requestFromNamedValues_(namedValues) {
  function first(name) { const value = namedValues[name]; return Array.isArray(value) ? value[0] : value; }
  return normalizeRequest({
    requester_name: first('Requester Name') || first('Name'),
    requester_email: first('Requester Email') || first('Email'),
    request_type: first('Request Type') || first('Type'),
    priority: first('Priority'),
    notes: first('Notes') || first('Description')
  });
}

function createRequest_(request, timestamp) {
  const settings = getSettings_();
  const submittedAt = timestamp || new Date();
  const dueAt = calculateDueAt(submittedAt, request.priority, settings.slaHours);
  const owner = getOwnerForType_(request.request_type, settings);
  const requestId = nextRequestId_(submittedAt);
  const slaStatus = getSlaStatus(new Date(), dueAt, 'New', settings.dueSoonHours);
  const row = [requestId, submittedAt, request.requester_name, request.requester_email, request.request_type, request.priority, owner, 'New', dueAt, slaStatus, '', request.notes, new Date()];
  const sheet = SpreadsheetApp.getActive().getSheetByName(WORKFLOW.sheets.requests);
  sheet.appendRow(row);
  appendAudit_(requestId, 'request_created', '', 'New', request.requester_email);
  if (settings.notificationsEnabled && owner) sendOwnerNotification_(row);
  return requestId;
}

function handleFormSubmit(e) {
  try {
    if (!e || !e.namedValues) throw new Error('Form submit event did not include namedValues.');
    const request = requestFromNamedValues_(e.namedValues);
    createRequest_(request, e.values && e.values[0] ? new Date(e.values[0]) : new Date());
    refreshDashboard();
  } catch (error) {
    logError_('handleFormSubmit', error);
    throw error;
  }
}

// Reconstruct the last *accepted* status from the append-only audit sheet.
// This is needed for bulk edits, whose Apps Script events contain no oldValue.
function latestAuditedStatuses_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(WORKFLOW.sheets.audit);
  const known = {};
  if (!sheet || sheet.getLastRow() < 2) return known;
  const values = sheet.getRange(2, 1, sheet.getLastRow() - 1, WORKFLOW.auditHeaders.length).getValues();
  values.forEach(function(row) {
    if (row[2] !== 'request_created' && row[2] !== 'status_changed') return;
    const value = parseStatus(row[4]);
    if (row[1] && value) known[String(row[1])] = value;
  });
  return known;
}

function handleRequestEdit(e) {
  try {
    if (!e || !e.range) return;
    const range = e.range;
    const sheet = range.getSheet();
    if (sheet.getName() !== WORKFLOW.sheets.requests) return;

    const firstRow = Math.max(2, range.getRow());
    const lastRow = range.getRow() + range.getNumRows() - 1;
    if (lastRow < firstRow) return;
    const lastColumn = range.getColumn() + range.getNumColumns() - 1;
    const statusTouched = range.getColumn() <= WORKFLOW.statusColumn &&
      lastColumn >= WORKFLOW.statusColumn;

    if (statusTouched) {
      const audited = latestAuditedStatuses_();
      const multiCell = range.getNumRows() !== 1 || range.getNumColumns() !== 1;
      if (multiCell) {
        // Never authorize bulk changes without a per-row oldValue. Restore audited
        // values; missing audit history is explicitly flagged for manual recovery.
        const missing = [];
        for (let row = firstRow; row <= lastRow; row++) {
          const requestId = sheet.getRange(row, 1).getValue();
          const previous = audited[String(requestId)];
          if (previous) sheet.getRange(row, WORKFLOW.statusColumn).setValue(previous);
          else missing.push(String(requestId || 'row ' + row));
        }
        if (missing.length) {
          throw new Error('Bulk status edit could not be fully restored: missing audit history for ' + missing.join(', '));
        }
        SpreadsheetApp.getActive().toast('Bulk status edits are blocked; previous audited statuses restored.');
        refreshDashboard();
        return;
      }

      const requestId = sheet.getRange(firstRow, 1).getValue();
      const previous = audited[String(requestId)] || parseStatus(e.oldValue);
      const updated = parseStatus(e.value);
      if (!previous) {
        throw new Error('Status edit blocked: no reliable prior status for request ' + requestId + '. Restore from audit or backup.');
      }
      if (!updated || !isValidStatusTransition(previous, updated)) {
        sheet.getRange(firstRow, WORKFLOW.statusColumn).setValue(previous);
        SpreadsheetApp.getActive().toast('Invalid status transition: ' + previous + ' -> ' + e.value);
        return;
      }
      // Standardize any accepted case/spacing variation before recording it.
      sheet.getRange(firstRow, WORKFLOW.statusColumn).setValue(updated);
      if (updated === previous) return;
      if (updated === 'Completed') {
        sheet.getRange(firstRow, WORKFLOW.completedAtColumn).setValue(new Date());
      }
      appendAudit_(requestId, 'status_changed', previous, updated,
        Session.getActiveUser().getEmail() || 'system');
    }
    // Edit triggers also support multi-row edits that do not touch Status.
    const stamp = new Date();
    sheet.getRange(firstRow, WORKFLOW.lastUpdatedColumn, lastRow - firstRow + 1, 1)
      .setValues(Array.from({length: lastRow - firstRow + 1}, function() { return [stamp]; }));
    refreshDashboard();
  } catch (error) {
    logError_('handleRequestEdit', error);
    SpreadsheetApp.getActive().toast('Workflow edit needs review; see Errors and Audit_Log.');
  }
}
