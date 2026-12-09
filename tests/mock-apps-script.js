/** Small deterministic emulator for the Apps Script services this repository uses.
 * It is NOT a Google-hosted integration environment. No external APIs are called.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class FakeRange {
  constructor(sheet, row, col, numRows = 1, numCols = 1) {
    this.sheet = sheet; this.row = row; this.col = col;
    this.numRows = numRows; this.numCols = numCols;
  }
  getSheet() { return this.sheet; }
  getRow() { return this.row; }
  getColumn() { return this.col; }
  getNumRows() { return this.numRows; }
  getNumColumns() { return this.numCols; }
  getValues() {
    const out = [];
    for (let i=0;i<this.numRows;i++) {
      const row=[];
      for(let j=0;j<this.numCols;j++) row.push(this.sheet.rows[this.row + i-1]?.[this.col +j-1] ?? '');
      out.push(row);
    }
    return out;
  }
  setValues(data) {
    if(data.length !== this.numRows || data.some(r=>r.length !== this.numCols)) throw Error('range dimensions mismatch');
    for (let i=0;i<this.numRows;i++) {
      while(this.sheet.rows.length < this.row+i) this.sheet.rows.push([]);
      const r=this.sheet.rows[this.row+i-1];
      for(let j=0;j<this.numCols;j++) r[this.col+j-1]=data[i][j];
    }
    return this;
  }
  getValue() { return this.getValues()[0][0]; }
  setValue(value) {return this.setValues([[value]]);}
  setDataValidation(rule) {this.sheet.validationRules.push({range: [this.row,this.col,this.numRows,this.numCols],rule});return this;}
}
class FakeSheet {
  constructor(name, rows = []) {
    this.name=name; this.rows=rows.map(r=>r.slice()); this.cleared=0; this.validationRules=[]; this.frozen=0;
  }
  getName() {return this.name;}
  getLastRow() {
    for(let i=this.rows.length-1;i>=0;i--){
      if(this.rows[i].some(v=>v!==''&&v!==null&&v!==undefined))return i+1;
    }
    return 0;
  }
  getMaxRows() {return Math.max(101,this.rows.length);}
  getRange(row,col,numRows=1,numCols=1){return new FakeRange(this,row,col,numRows,numCols);}
  getDataRange(){let last=Math.max(1,this.getLastRow());let cols=Math.max(1,...this.rows.map(r=>r.length));return this.getRange(1,1,last,cols);}
  appendRow(row){this.rows.push(row.slice());return this;}
  clear(){this.rows=[];this.cleared++;return this;}
  setFrozenRows(n){this.frozen=n;return this;}
}
class FakeSpreadsheet {
  constructor(){this.sheets={};this.toasts=[];}
  getSheetByName(name){return this.sheets[name]||null;}
  insertSheet(name){if(this.sheets[name])throw Error('exists');return (this.sheets[name]=new FakeSheet(name));}
  toast(message){this.toasts.push(message);}
  useSheet(name, rows){return (this.sheets[name]=new FakeSheet(name,rows));}
}
const ROOT=path.resolve(__dirname,'..');
function newEnvironment(){
  const spreadsheet=new FakeSpreadsheet();
  const props=new Map(), mail=[];const lock={waited:0,released:0,waitLock(){this.waited++},releaseLock(){this.released++}};
  const scriptProperties={getProperty:key=>props.get(key)??null,setProperty:(key,value)=>{props.set(key,String(value));}};
  const ctx={console,Date,Math,Number,String,Array,Object,Error,JSON, isFinite,
    SpreadsheetApp:{getActive:()=>spreadsheet,newDataValidation:()=>({requireValueInList(){return this;},setAllowInvalid(){return this;},build(){return {valid:true};}})},
    Session:{getScriptTimeZone:()=> 'Asia/Manila',getActiveUser:()=>({getEmail:()=> 'operator@example.com'})},
    LockService:{getScriptLock:()=>lock},
    PropertiesService:{getScriptProperties:()=>scriptProperties},
    Utilities:{formatDate(date,tz,format){
      if(format!=='yyyyMMdd')throw Error('unsupported date format');
      const pieces=new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
      const get=s=>pieces.find(x=>x.type===s).value;
      return `${get('year')}${get('month')}${get('day')}`;
    }},
    MailApp:{sendEmail:message=>mail.push(message)},
    ScriptApp:{getProjectTriggers:()=>[],newTrigger:()=>({forSpreadsheet(){return this;},onEdit(){return this;},onFormSubmit(){return this;},timeBased(){return this;},everyHours(){return this;},create(){return this;}})},
  };
  vm.createContext(ctx);
  for (const file of ['Config.gs','Core.gs','Settings.gs','Logging.gs','Dashboard.gs','Notifications.gs','SlaMonitor.gs','Workflow.gs','Setup.gs','Demo.gs']){
    vm.runInContext(fs.readFileSync(path.join(ROOT,'src',file),'utf8'),ctx,{filename:file});
  }
  ctx.WORKFLOW = vm.runInContext('WORKFLOW', ctx);
  return {ctx,spreadsheet,props,mail,lock,FakeSheet};
}
module.exports={newEnvironment,FakeSheet};
