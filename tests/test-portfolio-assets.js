const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {buildDemo,buildAssets}=require('../scripts/build_portfolio_preview');
const root=path.resolve(__dirname,'..');
let passed=0;
function test(name,fn){fn();passed++;console.log('PASS',name)}

test('synthetic demonstration has verified business totals',()=>{
 const demo=buildDemo();
 assert.equal(demo.classification,'synthetic_offline_demonstration');
 assert.equal(demo.as_of,'2026-10-08T13:00:00.000Z');
 assert.equal(demo.total_requests,6);
 assert.equal(demo.open_requests,4);
 assert.equal(demo.completed,1);
 assert.equal(demo.overdue,2);
 assert.equal(demo.due_soon,1);
 assert.equal(demo.email_notifications_sent,0);
 assert.equal(demo.rows.length,6);
 assert.equal(Object.values(demo.owner_assignment_counts).reduce((a,b)=>a+b,0),6);
 assert.ok(demo.rows.every(x=>x.request_id.startsWith('REQ-202610')));
});
test('every published asset matches fresh offline Apps Script logic',()=>{
 const assets=buildAssets();assert.equal(Object.keys(assets).length,4);
 for(const [relative,text] of Object.entries(assets)){
   assert.equal(fs.readFileSync(path.join(root,relative),'utf8'),text,relative);
 }
});
test('SVGs contain honest synthetic-data labels and accessibly named charts',()=>{
 const assets=buildAssets();
 for(const [name,body] of Object.entries(assets)){
  if(!name.endsWith('.svg'))continue;
  assert.match(body,/<svg[^>]+role="img"/);
  assert.match(body,/<title>.*<\/title>/);
  assert.match(body,/Synthetic local demonstration/);
  assert.match(body,/No real client records/);
 }
});
test('each Apps Script file compiles in a Node V8 parser',()=>{
 for(const file of fs.readdirSync(path.join(root,'src'))){
  if(file.endsWith('.gs'))new vm.Script(fs.readFileSync(path.join(root,'src',file),'utf8'),{filename:file});
 }
});
console.log(`\n${passed} preview/compile checks passed`);
