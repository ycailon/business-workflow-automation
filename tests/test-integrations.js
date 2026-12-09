const assert=require('node:assert/strict');
const {newEnvironment}=require('./mock-apps-script');

let passed=0,failed=0;
function test(name,fn){try{fn();passed++;console.log('PASS',name);}catch(e){failed++;console.error('FAIL',name,'=>',e.message)}}
function init(){const e=newEnvironment(), {ctx,spreadsheet}=e;
 for(const name of Object.values(JSON.parse(JSON.stringify(ctx.WORKFLOW.sheets))))spreadsheet.insertSheet(name);
 const w=ctx.WORKFLOW;
 spreadsheet.getSheetByName(w.sheets.requests).appendRow([...w.requestHeaders]);
 spreadsheet.getSheetByName(w.sheets.config).appendRow([...w.configHeaders]);
 spreadsheet.getSheetByName(w.sheets.audit).appendRow([...w.auditHeaders]);
 spreadsheet.getSheetByName(w.sheets.errors).appendRow([...w.errorHeaders]);
 spreadsheet.getSheetByName(w.sheets.config).getRange(2,1,9,3).setValues([
  ['SLA','Low','72'],['SLA','Normal','48'],['SLA','High','24'],['SLA','Urgent','8'],
  ['OWNER','Finance','finance@example.com'],['OWNER','Operations','operations@example.com'],
  ['OWNER','DEFAULT','admin@example.com'],['SETTING','notifications_enabled','false'],['SETTING','due_soon_hours','4']]);
 return e;
}
const exampleRow=(id,status='New',due='2026-10-07T01:00:00Z')=>[id,new Date('2026-10-06T00:00:00Z'),'Ana','ana@example.com','Finance','High','finance@example.com',status,new Date(due),'Overdue','', 'Synthetic request', new Date('2026-10-06T00:00:00Z')];

test('setup refuses mismatched headers without erasing existing records',()=>{
 const {ctx,spreadsheet}=init();
 const req=spreadsheet.getSheetByName('Requests');req.rows[0][0]='Wrong Header';req.appendRow(exampleRow('REQ-1'));
 assert.throws(()=>ctx.setupWorkbook(),/header|schema|mismatch/i);
 assert.equal(req.cleared,0);assert.equal(req.getLastRow(),2);
});
test('setup is repeatable and preserves existing records and config',()=>{
 const {ctx,spreadsheet}=init();const req=spreadsheet.getSheetByName('Requests');req.appendRow(exampleRow('REQ-1'));
 ctx.setupWorkbook();ctx.setupWorkbook();
 assert.equal(req.cleared,0);assert.equal(req.getLastRow(),2);
 assert.equal(spreadsheet.getSheetByName('Config').getLastRow(),10);
});
test('request ID uses same local date as sequence key',()=>{
 const {ctx,props,lock}=init();
 const id=ctx.nextRequestId_(new Date('2026-10-07T17:00:00Z'));
 assert.equal(id,'REQ-20261008-0001');assert.equal(props.get('request_sequence_20261008'),'1');
 assert.equal(lock.waited,1);assert.equal(lock.released,1);
});
test('request ID increments under script lock for consecutive requests',()=>{
 const {ctx,lock}=init();
 assert.equal(ctx.nextRequestId_('2026-10-07T09:00:00Z'),'REQ-20261007-0001');
 assert.equal(ctx.nextRequestId_('2026-10-07T09:00:01Z'),'REQ-20261007-0002');
 assert.equal(lock.waited,2);assert.equal(lock.released,2);
});
test('unrecognized status never gains a valid transition through normalization',()=>{
 const {ctx}=init();
 assert.equal(ctx.isValidStatusTransition('Unknown','In Progress'),false);
 assert.equal(ctx.isValidStatusTransition('New','Bogus'),false);
});
test('invalid due dates and submission dates are not treated as healthy',()=>{
 const {ctx}=init();
 assert.equal(ctx.getSlaStatus('2026-10-07T10:00:00Z','bogus','New',4),'Invalid Due Date');
 assert.throws(()=>ctx.calculateDueAt('bad date','High',{Normal:48,High:24}),/date/i);
});
test('invalid SLA configuration fails rather than silently computing NaN',()=>{
 const {ctx,spreadsheet}=init();
 spreadsheet.getSheetByName('Config').rows[4][2]='garbage';
 assert.throws(()=>ctx.getSettings_(),/SLA|hours|valid/i);
});
test('zero due-soon hours is honored',()=>{
 const {ctx}=init();
 assert.equal(ctx.getSlaStatus('2026-10-07T10:00:00Z','2026-10-07T11:00:00Z','New',0),'On Track');
});
test('unchanged overdue digest does not send hourly repeats but can resend after interval',()=>{
 const {ctx,mail}=init();const row=exampleRow('REQ-1');
 ctx.sendOverdueDigest_([row],new Date('2026-10-07T12:00:00Z'),24);
 ctx.sendOverdueDigest_([row],new Date('2026-10-07T13:00:00Z'),24);
 assert.equal(mail.length,1);
 ctx.sendOverdueDigest_([row],new Date('2026-10-08T12:01:00Z'),24);
 assert.equal(mail.length,2);
});
test('new overdue request triggers digest before interval',()=>{
 const {ctx,mail}=init();const row=exampleRow('REQ-1');
 ctx.sendOverdueDigest_([row],new Date('2026-10-07T12:00:00Z'),24);
 ctx.sendOverdueDigest_([row,exampleRow('REQ-2')],new Date('2026-10-07T13:00:00Z'),24);
 assert.equal(mail.length,2);
});
test('notification default remains off and request owner selection works',()=>{
 const {ctx,spreadsheet,mail}=init();const req=ctx.normalizeRequest({requester_name:' Ana ',requester_email:'ana@example.com',request_type:'Finance',priority:'High',notes:'Invoice'});
 const requestId=ctx.createRequest_(req,new Date('2026-10-07T00:00:00Z'));
 assert.match(requestId,/^REQ-20261007-0001$/);assert.equal(mail.length,0);
 assert.equal(spreadsheet.getSheetByName('Requests').rows[1][6],'finance@example.com');
});
test('bulk status paste restores last known audited values',()=>{
 const {ctx,spreadsheet}=init();const req=spreadsheet.getSheetByName('Requests'),audit=spreadsheet.getSheetByName('Audit_Log');
 req.appendRow(exampleRow('REQ-1','Completed'));req.appendRow(exampleRow('REQ-2','Completed'));
 audit.appendRow([new Date(),'REQ-1','request_created','','New','system']);audit.appendRow([new Date(),'REQ-2','request_created','','New','system']);
 ctx.handleRequestEdit({range:req.getRange(2,8,2,1)});
 assert.equal(req.rows[1][7],'New');assert.equal(req.rows[2][7],'New');
 assert.equal(audit.getLastRow(),3);
});
test('single-cell status edit uses audited state, not assumed New on missing oldValue',()=>{
 const {ctx,spreadsheet}=init();const req=spreadsheet.getSheetByName('Requests'),audit=spreadsheet.getSheetByName('Audit_Log');
 req.appendRow(exampleRow('REQ-1','In Progress'));
 audit.appendRow([new Date(),'REQ-1','request_created','','New','system']);
 audit.appendRow([new Date(),'REQ-1','status_changed','New','Completed','system']);
 ctx.handleRequestEdit({range:req.getRange(2,8),value:'In Progress'});
 assert.equal(req.rows[1][7],'Completed');assert.equal(audit.getLastRow(),3);
});
test('valid single-cell status change adds audit and completion time',()=>{
 const {ctx,spreadsheet}=init();const req=spreadsheet.getSheetByName('Requests'),audit=spreadsheet.getSheetByName('Audit_Log');
 req.appendRow(exampleRow('REQ-1','Completed'));
 audit.appendRow([new Date(),'REQ-1','request_created','','New','system']);
 audit.appendRow([new Date(),'REQ-1','status_changed','New','In Progress','operator']);
 ctx.handleRequestEdit({range:req.getRange(2,8),oldValue:'In Progress',value:'Completed'});
 assert.equal(req.rows[1][7],'Completed');assert.ok(req.rows[1][10] instanceof Date);
 assert.equal(audit.rows[3][2],'status_changed');
});
test('fresh workbook setup seeds config but never enables notifications',()=>{
 const {ctx,spreadsheet,mail}=newEnvironment();
 ctx.setupWorkbook();
 const config=spreadsheet.getSheetByName('Config');
 assert.equal(config.getLastRow(),11);
 assert.equal(ctx.getSettings_().notificationsEnabled,false);
 assert.equal(ctx.getSettings_().overdueDigestIntervalHours,24);
 assert.equal(mail.length,0);
});
test('missing audit record on bulk edit is visibly logged for manual recovery',()=>{
 const {ctx,spreadsheet}=init();const req=spreadsheet.getSheetByName('Requests');
 req.appendRow(exampleRow('REQ-UNTRACKED','Completed'));
 ctx.handleRequestEdit({range:req.getRange(2,8,1,2)});
 const errors=spreadsheet.getSheetByName('Errors');
 assert.equal(errors.getLastRow(),2);
 assert.match(String(errors.rows[1][2]),/missing audit history/i);
});
test('hourly SLA monitor updates statuses and dashboard but sends no emails by default',()=>{
 const {ctx,spreadsheet,mail}=init();const req=spreadsheet.getSheetByName('Requests');
 req.appendRow(exampleRow('REQ-1','New','2020-01-01T00:00:00Z'));
 ctx.checkSlaStatuses();
 assert.equal(req.rows[1][9],'Overdue');
 assert.equal(spreadsheet.getSheetByName('Dashboard').rows[4][1],1);
 assert.equal(mail.length,0);
});
test('invalid overdue digest interval is rejected',()=>{
 const {ctx,spreadsheet}=init();
 spreadsheet.getSheetByName('Config').appendRow(['SETTING','overdue_digest_interval_hours','0']);
 assert.throws(()=>ctx.getSettings_(),/overdue_digest_interval_hours/);
});
test('failed MailApp send does not mark digest as delivered',()=>{
 const {ctx,props}=init();
 ctx.MailApp.sendEmail=()=>{throw Error('simulated quota exceeded');};
 assert.throws(()=>ctx.sendOverdueDigest_([exampleRow('REQ-1')],new Date('2026-10-07T12:00:00Z'),24),/quota/);
 assert.equal([...props.keys()].filter(k=>k.startsWith('overdue_digest_state_')).length,0);
});
test('form-submit mock normalizes request and records an audit event',()=>{
 const {ctx,spreadsheet}=init();
 ctx.handleFormSubmit({namedValues:{'Requester Name':['Ana Reyes'],'Requester Email':['ANA@EXAMPLE.COM'],'Request Type':['Finance'],'Priority':['urgent'],'Notes':['  Invoice  issue ']},values:['2026-10-07T00:00:00Z']});
 const req=spreadsheet.getSheetByName('Requests'),audit=spreadsheet.getSheetByName('Audit_Log');
 assert.equal(req.rows[1][2],'Ana Reyes');assert.equal(req.rows[1][3],'ana@example.com');
 assert.equal(req.rows[1][5],'Urgent');assert.equal(audit.rows[1][2],'request_created');
});
console.log(`\n${passed} mock integrations passed; ${failed} failed`);
if(failed)process.exitCode=1;
