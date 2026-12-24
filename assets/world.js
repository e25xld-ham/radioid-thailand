import {parseCsvText, buildAnyToneCsv} from './app.js';

let contacts, countries, thai;
function load(text) {
  const rows = parseCsvText(text);
  const head = (rows.shift() || []).map(x=>x.trim().toUpperCase().replace(/ /g,'_'));
  const cols = ['RADIO_ID','CALLSIGN','FIRST_NAME','LAST_NAME','CITY','STATE','COUNTRY'];
  const ix = cols.map(c=>head.indexOf(c));
  if(ix[0]<0 || ix[1]<0 || ix[6]<0) throw Error('เลือกไฟล์ user.csv ต้นฉบับจาก RadioID.net ที่มี RADIO_ID, CALLSIGN และ COUNTRY');
  const unique = new Map();
  for(const r of rows) {
    const a = ix.map(i=>(r[i]||'').trim().replace(/[\r\n\0]+/g,' ').replace(/^[=+@-]/,"'$&"));
    const id = Number(a[0]);
    if(!/^\d{1,8}$/.test(a[0]) || id<1 || id>16777215 || !a[1] || unique.has(id)) continue;
    a[0]=String(id);
    unique.set(id,a);
  }
  if(!unique.size) throw Error('ไม่มี Radio ID ที่ใช้งานได้ในไฟล์นี้');
  contacts=[...unique.values()].sort((a,b)=>a[0]-b[0]);
  countries=new Map(); thai=[];
  for(const a of contacts){
    if(/^520\d{4}$/.test(a[0]) || /^thailand$/i.test(a[6])) {thai.push(a);continue;}
    const key=a[6].toUpperCase();
    if(!countries.has(key)) countries.set(key,[]);
    countries.get(key).push(a);
  }
  return {total:contacts.length,thai:thai.length,skipped:rows.length-contacts.length};
}
function select(limit){
  if(!limit || limit>=contacts.length) return contacts;
  const out=thai.slice(0,limit);
  if(out.length===limit) return out;
  let sum=0,used=0;
  for(const group of countries.values()){
    const size=group.length;
    sum+=size;
    const end=Math.round(sum*(limit-thai.length)/(contacts.length-thai.length));
    const n=end-used;
    for(let i=0;i<n;i++) out.push(group[Math.floor((i+.5)*size/n)]);
    used=end;
  }
  return out.sort((a,b)=>a[0]-b[0]);
}
function convert(limit){
  const set=select(limit), parts=[];
  const header='RADIO_ID,CALLSIGN,FIRST_NAME,LAST_NAME,CITY,STATE,COUNTRY\n';
  for(let i=0;i<set.length;i+=4000){
    const raw=set.slice(i,i+4000).map(row=>row.map(x=>'"'+x.replace(/"/g,'""')+'"').join(',')).join('\n');
    let csv=buildAnyToneCsv(header+raw);
    if(i) csv=csv.slice(csv.indexOf('\n')+1).replace(/^(\d+),/gm,(_,n)=>(i+Number(n))+',');
    parts.push(csv);
  }
  return new Blob(parts,{type:'text/csv;charset=utf-8'});
}
self.onmessage=async ({data})=>{
  try{
    if(data.file) {
      if(data.file.size>100*1024*1024) throw Error('ไฟล์ใหญ่เกิน 100 MB');
      self.postMessage(load(await data.file.text()));
    } else self.postMessage({blob:convert(data.limit)});
  } catch(e){self.postMessage({error:e.message});}
};
