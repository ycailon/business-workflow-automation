function normalizeText(value) {
  return String(value == null ? '' : value).trim().replace(/\s+/g, ' ');
}

function normalizePriority(value) {
  const cleaned = normalizeText(value).toLowerCase();
  const aliases = { low: 'Low', normal: 'Normal', medium: 'Normal', high: 'High', urgent: 'Urgent' };
  return aliases[cleaned] || 'Normal';
}

function parseStatus(value) {
  const cleaned = normalizeText(value).toLowerCase();
  const values = {
    'new': 'New',
    'in progress': 'In Progress',
    'waiting': 'Waiting',
    'completed': 'Completed',
    'cancelled': 'Cancelled'
  };
  return values[cleaned] || null;
}

// Retained for request defaults; never use this fallback to authorize an edit.
function normalizeStatus(value) {
  return parseStatus(value) || 'New';
}

// The optional dateKey is the same local yyyyMMdd key used by the Apps Script counter.
// Without it, this pure helper preserves the original UTC behavior for local tests.
function makeRequestId(timestamp, sequence, dateKey) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid request timestamp.');
  if (!Number.isSafeInteger(Number(sequence)) || Number(sequence) < 1) {
    throw new Error('Invalid request sequence.');
  }
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const key = dateKey == null ? `${yyyy}${mm}${dd}` : String(dateKey);
  if (!/^\d{8}$/.test(key)) throw new Error('Invalid request date key.');
  return `REQ-${key}-${String(sequence).padStart(4, '0')}`;
}

function calculateDueAt(submittedAt, priority, slaHours) {
  const submitted = new Date(submittedAt);
  if (!Number.isFinite(submitted.getTime())) throw new Error('Invalid submitted date.');
  const configured = slaHours[normalizePriority(priority)];
  const hours = Number(configured == null ? (slaHours.Normal == null ? 48 : slaHours.Normal) : configured);
  if (!Number.isFinite(hours) || hours <= 0) throw new Error('Invalid SLA hours.');
  return new Date(submitted.getTime() + hours * 60 * 60 * 1000);
}

function getSlaStatus(now, dueAt, requestStatus, dueSoonHours) {
  const status = parseStatus(requestStatus);
  if (!status) return 'Invalid Status';
  if (status === 'Completed') return 'Completed';
  if (status === 'Cancelled') return 'Cancelled';
  const remaining = new Date(dueAt).getTime() - new Date(now).getTime();
  if (!Number.isFinite(remaining)) return 'Invalid Due Date';
  const windowHours = dueSoonHours == null ? 4 : Number(dueSoonHours);
  if (!Number.isFinite(windowHours) || windowHours < 0) return 'Invalid SLA';
  if (remaining < 0) return 'Overdue';
  if (remaining <= windowHours * 60 * 60 * 1000) return 'Due Soon';
  return 'On Track';
}

function isValidStatusTransition(fromStatus, toStatus) {
  const from = parseStatus(fromStatus);
  const to = parseStatus(toStatus);
  if (!from || !to) return false;
  const allowed = {
    'New': ['New', 'In Progress', 'Cancelled'],
    'In Progress': ['In Progress', 'Waiting', 'Completed', 'Cancelled'],
    'Waiting': ['Waiting', 'In Progress', 'Completed', 'Cancelled'],
    'Completed': ['Completed'],
    'Cancelled': ['Cancelled']
  };
  return allowed[from].indexOf(to) !== -1;
}

function normalizeRequest(input) {
  return {
    requester_name: normalizeText(input.requester_name),
    requester_email: normalizeText(input.requester_email).toLowerCase(),
    request_type: normalizeText(input.request_type),
    priority: normalizePriority(input.priority),
    notes: normalizeText(input.notes)
  };
}
