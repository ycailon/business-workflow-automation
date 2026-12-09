function sendOwnerNotification_(row) {
  const owner = row[6];
  if (!owner) return;
  MailApp.sendEmail({
    to: owner,
    subject: 'New request ' + row[0] + ' - ' + row[4],
    body: 'A new ' + row[5] + ' priority request was assigned to you.\n\nRequest: ' + row[0] + '\nDue: ' + row[8] + '\nNotes: ' + row[11]
  });
}

// Send only on a changed overdue set or after the configured reminder interval.
// Script Properties store the last digest fingerprint per owner, not request notes.
function sendOverdueDigest_(rows, now, intervalHours) {
  const grouped = {};
  rows.forEach(function(row) {
    const owner = normalizeText(row[6]);
    if (!owner) return;
    if (!grouped[owner]) grouped[owner] = [];
    grouped[owner].push(row);
  });
  const owners = Object.keys(grouped).sort();
  if (!owners.length) return 0;

  const current = now == null ? new Date() : new Date(now);
  const hours = intervalHours == null ? 24 : Number(intervalHours);
  if (!Number.isFinite(current.getTime()) || !Number.isFinite(hours) || hours < 1) {
    throw new Error('Invalid overdue digest date or interval.');
  }
  const properties = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  let sent = 0;
  lock.waitLock(10000);
  try {
    owners.forEach(function(owner) {
      const items = grouped[owner].slice().sort(function(a, b) {
        return String(a[0]).localeCompare(String(b[0]));
      });
      const fingerprint = JSON.stringify(items.map(function(row) {
        const due = new Date(row[8]);
        return [String(row[0]), Number.isFinite(due.getTime()) ? due.toISOString() : String(row[8])];
      }));
      const key = 'overdue_digest_state_' + owner.toLowerCase();
      const saved = properties.getProperty(key);
      let previous = null;
      try { previous = saved ? JSON.parse(saved) : null; } catch (_) { previous = null; }
      if (previous && previous.fingerprint === fingerprint &&
          Number.isFinite(Number(previous.sentAt)) &&
          current.getTime() - Number(previous.sentAt) >= 0 &&
          current.getTime() - Number(previous.sentAt) < hours * 60 * 60 * 1000) return;

      const body = items.map(function(row) {
        return row[0] + ' | ' + row[4] + ' | ' + row[5] + ' | due ' + row[8];
      }).join('\n');
      MailApp.sendEmail({
        to: owner,
        subject: 'Overdue request digest (' + items.length + ')',
        body: body
      });
      // Only mark a digest as sent after MailApp succeeds.
      properties.setProperty(key, JSON.stringify({fingerprint: fingerprint, sentAt: current.getTime()}));
      sent += 1;
    });
  } finally {
    lock.releaseLock();
  }
  return sent;
}
