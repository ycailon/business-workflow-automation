function getSettings_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(WORKFLOW.sheets.config);
  const values = sheet.getDataRange().getValues();
  const slaHours = { Low: 72, Normal: 48, High: 24, Urgent: 8 };
  const owners = {};
  let notificationsEnabled = false;
  let dueSoonHours = 4;
  let overdueDigestIntervalHours = 24;

  values.slice(1).forEach(function(row) {
    const type = normalizeText(row[0]).toUpperCase();
    const key = normalizeText(row[1]);
    const value = row[2];
    if (type === 'SLA') {
      const priority = normalizeText(key).toLowerCase();
      const canonical = normalizePriority(priority);
      if (!['low', 'normal', 'medium', 'high', 'urgent'].includes(priority)) {
        throw new Error('Unrecognized SLA priority: ' + key);
      }
      const hours = Number(value);
      if (normalizeText(value) === '' || !Number.isFinite(hours) || hours <= 0) {
        throw new Error('Invalid SLA hours for ' + key + ': expected a positive number.');
      }
      slaHours[canonical] = hours;
    }
    if (type === 'OWNER') owners[key] = normalizeText(value);
    if (type === 'SETTING' && key === 'notifications_enabled') notificationsEnabled = String(value).toLowerCase() === 'true';
    if (type === 'SETTING' && key === 'due_soon_hours') {
      const hours = Number(value);
      if (normalizeText(value) === '' || !Number.isFinite(hours) || hours < 0) {
        throw new Error('Invalid due_soon_hours: expected a nonnegative number.');
      }
      dueSoonHours = hours;
    }
    if (type === 'SETTING' && key === 'overdue_digest_interval_hours') {
      const hours = Number(value);
      if (normalizeText(value) === '' || !Number.isFinite(hours) || hours < 1) {
        throw new Error('Invalid overdue_digest_interval_hours: expected at least 1 hour.');
      }
      overdueDigestIntervalHours = hours;
    }
  });

  return { slaHours: slaHours, owners: owners, notificationsEnabled: notificationsEnabled,
    dueSoonHours: dueSoonHours, overdueDigestIntervalHours: overdueDigestIntervalHours };
}

function getOwnerForType_(requestType, settings) {
  return settings.owners[requestType] || settings.owners.DEFAULT || '';
}
