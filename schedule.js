export const MINUTE = 60000;
export const ZONE = 'America/Los_Angeles';
export const clock = new Intl.DateTimeFormat('en-US',{timeZone:ZONE,hour:'numeric',minute:'2-digit'});
export const dateLabel = new Intl.DateTimeFormat('en-US',{timeZone:ZONE,weekday:'short',month:'short',day:'numeric'});
const parts = new Intl.DateTimeFormat('en-US',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'});

export const SERVICE = {
  trimet:{name:'TriMet 35T',board:'SW Terwilliger & L&C Law School',note:'Stop 5797 · toward University of Portland'},
  otter:{name:'OtterBus',board:'Fowler Student Center',note:'Free for Lewis & Clark students, staff and faculty'}
};
export const STOPS = {
  downtown:{trimet:'SW Harrison & 6th',otter:'PSU · SW Broadway & Hall'},
  waterfront:{trimet:'S Macadam & Tram Tower'},
  rose:{trimet:'N Interstate & Rose Quarter Transit Center'},
  sellwood:{otter:'SE Tacoma & 13th · New Seasons'},
  tacoma:{otter:'Tacoma MAX Park & Ride'},
  fred:{otter:'Fred Meyer parking lot'},
  barbur:{otter:'Barbur Transit Center'}
};

const decode = value => {
  if (!value) return null;
  const [hour,min] = value.split(':').map(Number);
  return hour*60+min;
};
// Departures from Fowler and the next timed stop on the same published loop.
const weekday = [
  ['07:42','07:52','08:13','08:18'],['08:42','08:52','09:13','09:18'],
  ['09:42','09:52','10:13','10:18'],['10:42','10:52','11:13','11:18'],
  ['12:10','12:20','12:43','12:48'],['13:12','13:22','13:43','13:48'],
  ['14:12','14:22','14:43','14:48'],['15:12','15:22','15:43','15:48'],
  ['16:17','16:28','16:55','17:00'],['17:28','17:39','18:00','18:05'],
  ['19:00','19:11','19:27','19:32'],['19:58','20:08','20:22','20:27'],
  ['20:47','20:57',null,null]
].map(([depart,fred,sellwood,tacoma]) => ({
  depart:decode(depart),arrivals:{fred:decode(fred),...sellwood && {
    sellwood:decode(sellwood),tacoma:decode(tacoma),barbur:null}}
}));
const weekend = [10,11,12,14,15,16,17,19,20,21].map(hour => {
  const depart=hour*60;
  return {depart,arrivals:{fred:depart+10,sellwood:depart+22,downtown:depart+37}};
});
const fridayNight = [
  ['17:50','18:01','18:18','18:44'],['19:10','19:25','19:45','20:15'],['21:00','21:10','21:27','21:39']
].map(([depart,fred,sellwood,downtown]) => ({
  depart:decode(depart),arrivals:{fred:decode(fred),sellwood:decode(sellwood),downtown:decode(downtown)}
}));

function localParts(epoch) {
  return Object.fromEntries(parts.formatToParts(epoch).filter(item=>item.type!=='literal').map(item=>[item.type,Number(item.value)]));
}
export function serviceDay(epoch,offset=0) {
  const {year,month,day}=localParts(epoch);
  const date=new Date(Date.UTC(year,month-1,day+offset));
  return {year:date.getUTCFullYear(),month:date.getUTCMonth()+1,day:date.getUTCDate(),
    weekday:date.getUTCDay(),key:date.toISOString().slice(0,10).replaceAll('-','')};
}
export function localTime(day,minute) {
  const wanted=Date.UTC(day.year,day.month-1,day.day)+Math.round(minute*MINUTE);
  let guess=wanted+8*60*MINUTE;
  for(let attempt=0;attempt<2;attempt++){
    const p=localParts(guess);
    guess += Math.floor(wanted/MINUTE)*MINUTE-Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute);
  }
  return guess;
}
export function shuttlePlan(day) {
  if(day.key<'20260831'||day.key>'20270506') return {label:'Shuttle calendar unavailable',trips:[]};
  if(day.key>='20261218'&&day.key<='20270116') return {label:'No OtterBus during winter break',trips:[]};
  if ((day.key>='20261125'&&day.key<='20261129') || ['20270117','20270118'].includes(day.key)) {
    return {label:'OtterBus holiday schedule',trips:weekend};
  }
  if(day.weekday===0||day.weekday===6) return {label:'OtterBus weekend schedule',trips:weekend};
  if(day.weekday===5) return {label:'OtterBus Friday route changes at 5:50 PM',trips:[...weekday.slice(0,9),...fridayNight]};
  return {label:'OtterBus weekday route via Sellwood',trips:weekday};
}
function runs(agency,service,day) {
  const cal=agency.calendar[service];
  return agency.exceptions[day.key]?.[service] ??
    Boolean(cal&&day.key>=cal[0]&&day.key<=cal[1]&&cal[2][day.weekday]==='1');
}
export function departures(timetable,{destination,agency,start,walk,now}) {
  const filtered=[];
  const include=kind=>agency==='all'||kind===agency;
  function add(kind,day,departure,arrivals){
    if(!Object.hasOwn(arrivals,destination)) return;
    const at=localTime(day,departure);
    if(at<start) return;
    const arrival=arrivals[destination];
    filtered.push({kind,at,arrival:arrival===null?null:localTime(day,arrival),
      stop:STOPS[destination][kind],tooSoon:at<now+walk*MINUTE});
  }
  for(let offset=-1;offset<=1;offset++){
    const day=serviceDay(start,offset);
    if(include('trimet')&&timetable&&day.key>=timetable.start&&day.key<=timetable.end){
      for(const [service,departure,arrivals] of timetable.rides){
        if(runs(timetable,service,day)) add('trimet',day,departure,arrivals);
      }
    }
    if(include('otter')){
      for(const trip of shuttlePlan(day).trips) add('otter',day,trip.depart,trip.arrivals);
    }
  }
  filtered.sort((a,b)=>a.at-b.at);
  const rows=filtered.slice(0,12);
  const best=rows.reduce((best,row)=>row.tooSoon||row.arrival===null||(best&&best.arrival<=row.arrival)?best:row,null);
  return {rows,best};
}
