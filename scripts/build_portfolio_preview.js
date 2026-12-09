/** Generate/verify a fictional operations dashboard from real Apps Script rules.
 * No Google account, OAuth, email delivery, third-party service or npm dependency.
 */
const fs = require('node:fs');
const path = require('node:path');
const { newEnvironment } = require('../tests/mock-apps-script');

const ROOT = path.resolve(__dirname, '..');
const AS_OF = '2026-10-08T13:00:00.000Z';
const OUTPUTS = {
  'examples/demo_workflow_summary.json': 'json',
  'docs/assets/workflow-dashboard-synthetic.svg': 'dashboard',
  'docs/assets/sla-health-synthetic.svg': 'sla',
  'docs/assets/owner-routing-synthetic.svg': 'owners',
};
const palette = { bg:'#0d1928', panel:'#152738', mint:'#66e8be', blue:'#8fc0fa', yellow:'#f5c778', red:'#f19a9a', gray:'#afc3ce', white:'#f5f8ff' };

function escapeXml(value) {
  return String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function svgHeader(title, description) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 500" width="1000" height="500" role="img" aria-label="${escapeXml(title)}">
<title>${escapeXml(title)}</title><desc>${escapeXml(description)}</desc>
<rect width="1000" height="500" rx="20" fill="${palette.bg}"/>
<text x="44" y="58" fill="${palette.white}" font-family="Arial,sans-serif" font-size="30" font-weight="700">${escapeXml(title)}</text>
<text x="44" y="89" fill="${palette.gray}" font-family="Arial,sans-serif" font-size="17">Synthetic local demonstration · Not a Google Sheets screenshot</text>
`;
}
function svgFooter() {
  return `<text x="44" y="476" font-family="Arial,sans-serif" font-size="14" fill="${palette.gray}">Verified from deterministic Apps Script business rules · No real client records</text>\n</svg>\n`;
}
function buildDemo() {
  const { ctx, spreadsheet, mail } = newEnvironment();
  ctx.setupWorkbook();
  const requestSheet = spreadsheet.getSheetByName(ctx.WORKFLOW.sheets.requests);
  const cases = [
    {time:'2026-10-06T00:00:00Z',type:'Finance',priority:'High',requester:'Synthetic User 01',status:'New'},
    {time:'2026-10-08T09:00:00Z',type:'Operations',priority:'Normal',requester:'Synthetic User 02',status:'New'},
    {time:'2026-10-08T08:00:00Z',type:'Finance',priority:'Urgent',requester:'Synthetic User 03',status:'New'},
    {time:'2026-10-07T01:00:00Z',type:'Operations',priority:'High',requester:'Synthetic User 04',status:'Completed'},
    {time:'2026-10-07T02:00:00Z',type:'Finance',priority:'Low',requester:'Synthetic User 05',status:'Cancelled'},
    {time:'2026-10-07T01:00:30Z',type:'Finance',priority:'High',requester:'Synthetic User 06',status:'Waiting'},
  ];
  function editStatus(row, updated) {
    const oldValue = requestSheet.getRange(row, 8).getValue();
    requestSheet.getRange(row, 8).setValue(updated);
    ctx.handleRequestEdit({range:requestSheet.getRange(row,8),oldValue,value:updated});
    if (requestSheet.getRange(row,8).getValue() !== updated) throw Error('Demo status transition rejected: '+ updated);
  }
  for (const item of cases) {
    const normalized = ctx.normalizeRequest({
      requester_name:item.requester, requester_email:'fictional@example.invalid',
      request_type:item.type,priority:item.priority,notes:'Synthetic request only',
    });
    ctx.createRequest_(normalized,new Date(item.time));
    const row = requestSheet.getLastRow();
    if (item.status === 'Completed' || item.status === 'Waiting') editStatus(row,'In Progress');
    if (item.status !== 'New') editStatus(row,item.status);
  }
  const snapshot = requestSheet.getRange(2,1,requestSheet.getLastRow()-1,ctx.WORKFLOW.requestHeaders.length).getValues();
  const requestRows=[];
  for(let i=0;i<snapshot.length;i++) {
    const row=snapshot[i];
    const status=ctx.getSlaStatus(AS_OF,row[8],row[7],ctx.getSettings_().dueSoonHours);
    requestSheet.getRange(i+2,ctx.WORKFLOW.slaStatusColumn).setValue(status);
    requestRows.push({
      request_id:row[0], request_type:row[4], priority:row[5], owner:row[6],
      workflow_status:row[7], due_at:new Date(row[8]).toISOString(), sla_status:status,
    });
  }
  ctx.refreshDashboard();
  if (mail.length) throw Error('Demo unexpectedly sent a notification');
  const dashboardRows=spreadsheet.getSheetByName('Dashboard').getRange(2,1,6,2).getValues();
  const metrics=Object.fromEntries(dashboardRows.map(r=>[r[0],r[1]]));
  const countBy=field=>{
    const result={};for(const row of requestRows)result[row[field]]=(result[row[field]]||0)+1;
    return Object.fromEntries(Object.entries(result).sort(([a],[b])=>a.localeCompare(b)));
  };
  const summary={
    classification:'synthetic_offline_demonstration',
    as_of:AS_OF,
    total_requests:metrics['Total Requests'],open_requests:metrics['Open Requests'],
    completed:metrics['Completed'],overdue:metrics['Overdue'],due_soon:metrics['Due Soon'],
    invalid_sla_or_status:metrics['Invalid SLA / Status'],
    workflow_status_counts:countBy('workflow_status'),sla_status_counts:countBy('sla_status'),
    priority_counts:countBy('priority'),owner_assignment_counts:countBy('owner'),
    email_notifications_sent:mail.length,
    rows:requestRows,
  };
  if(summary.total_requests !== 6 || summary.open_requests !== 4 || summary.overdue !== 2 ||
     summary.due_soon !== 1 || summary.completed !== 1 || summary.email_notifications_sent !== 0)
    throw Error('Unexpected demo summary; inspect workflow or input changes before publishing');
  return summary;
}

function dashboardSvg(data) {
  const cards=[
    ['TOTAL REQUESTS',data.total_requests,palette.white],
    ['OPEN',data.open_requests,palette.blue],
    ['COMPLETED',data.completed,palette.mint],
    ['OVERDUE',data.overdue,palette.red],
  ];
  let result=svgHeader('Request workflow dashboard','Six simulated requests with routing and SLA checks.');
  cards.forEach(([label,value,color],i)=>{
    const x=44+i*238;
    result+=`<rect x="${x}" y="123" width="218" height="122" rx="14" fill="${palette.panel}"/>
<text x="${x+16}" y="160" fill="${palette.gray}" font-family="Arial,sans-serif" font-size="15">${label}</text>
<text x="${x+16}" y="219" fill="${color}" font-family="Arial,sans-serif" font-size="52" font-weight="700">${value}</text>\n`;
  });
  const statuses=['New','In Progress','Waiting','Completed','Cancelled'];
  let x=44;
  const colors=[palette.blue,palette.gray,palette.yellow,palette.mint,palette.red];
  result+=`<text x="44" y="294" fill="${palette.white}" font-family="Arial,sans-serif" font-size="20" font-weight="700">Workflow status distribution</text>\n`;
  const total=data.total_requests;
  statuses.forEach((label,i)=>{
    const value=data.workflow_status_counts[label]||0;
    if(value){let width=910*value/total;
      result+=`<rect x="${x}" y="317" width="${width}" height="38" fill="${colors[i]}"/>\n`;x+=width;
    }
  });
  statuses.forEach((label,i)=>{
    result+=`<rect x="${44+i*185}" y="394" width="11" height="11" rx="2" fill="${colors[i]}"/>
<text x="${60+i*185}" y="406" fill="${palette.gray}" font-family="Arial,sans-serif" font-size="16">${escapeXml(label)}: ${data.workflow_status_counts[label]||0}</text>\n`;
  });
  return result+svgFooter();
}
function slaSvg(data) {
  const rows=[['Overdue',data.sla_status_counts.Overdue||0,palette.red],['Due Soon',data.sla_status_counts['Due Soon']||0,palette.yellow],['On Track',data.sla_status_counts['On Track']||0,palette.blue],['Completed',data.sla_status_counts.Completed||0,palette.mint],['Cancelled',data.sla_status_counts.Cancelled||0,palette.gray]];
  let result=svgHeader('SLA health and work queue','Fixed reference time: October 8, 2026 at 13:00 UTC.');
  rows.forEach(([name,value,color],i)=>{
    const y=126+i*66,width=600*value/data.total_requests;
    result+=`<text x="44" y="${y+22}" fill="${palette.white}" font-family="Arial,sans-serif" font-size="18">${name}</text>
<rect x="225" y="${y}" width="600" height="32" rx="7" fill="${palette.panel}"/>
<rect x="225" y="${y}" width="${width}" height="32" rx="7" fill="${color}"/>
<text x="842" y="${y+23}" fill="${palette.white}" font-family="Arial,sans-serif" font-size="22" font-weight="700">${value}</text>\n`;
  });
  return result+svgFooter();
}
function ownersSvg(data) {
  const entries=Object.entries(data.owner_assignment_counts).sort(([a],[b])=>a.localeCompare(b));
  let result=svgHeader('Request assignment by owner','Synthetic owner addresses only.');
  entries.forEach(([owner,count],i)=>{
    const y=150+i*120,width=630*count/data.total_requests;
    result+=`<text x="44" y="${y}" fill="${palette.white}" font-family="Arial,sans-serif" font-size="21">${escapeXml(owner)}</text>
<rect x="44" y="${y+20}" width="670" height="44" fill="${palette.panel}" rx="8"/>
<rect x="44" y="${y+20}" width="${width}" height="44" fill="${i===0?palette.mint:palette.blue}" rx="8"/>
<text x="755" y="${y+55}" fill="${palette.white}" font-family="Arial,sans-serif" font-size="32" font-weight="700">${count}</text>\n`;
  });
  return result+svgFooter();
}
function buildAssets() {
  const data=buildDemo();
  return {
    'examples/demo_workflow_summary.json':JSON.stringify(data,null,2)+'\n',
    'docs/assets/workflow-dashboard-synthetic.svg':dashboardSvg(data),
    'docs/assets/sla-health-synthetic.svg':slaSvg(data),
    'docs/assets/owner-routing-synthetic.svg':ownersSvg(data),
  };
}
function main(args=process.argv.slice(2)) {
  if(args.length!==1 || !['--write','--verify'].includes(args[0])){
    console.error('Usage: node scripts/build_portfolio_preview.js --write|--verify');process.exitCode=2;return;
  }
  const content=buildAssets();
  for(const [name,expected] of Object.entries(content)){
    const target=path.join(ROOT,name);
    if(args[0]==='--write'){
      fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,expected,'utf8');
    }else{
      if(!fs.existsSync(target) || fs.readFileSync(target,'utf8')!==expected){
        throw Error(`Published artifact ${name} differs from verified local workflow output. Run --write intentionally and review diff.`);
      }
    }
  }
  console.log(`${args[0]==='--write'?'Generated':'Verified'} ${Object.keys(content).length} synthetic workflow assets from Apps Script logic.`);
}
if(require.main===module)main();
module.exports={buildDemo,buildAssets,main};
