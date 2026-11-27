import {MINUTE,clock,dateLabel,serviceDay,localTime,SERVICE,STOPS,shuttlePlan,departures} from './schedule.js';

const byId=id=>document.getElementById(id);
const destination=byId('destination'), departure=byId('departure'), walk=byId('walk');
const board=byId('departures'), status=byId('status'), clockDisplay=byId('clock');
const tabs=[...document.querySelectorAll('[data-agency]')];
let agency='all', timetable, loaded=false, nextChoice, menuDay;
try {
  const prefs=JSON.parse(localStorage.getItem('campus-bus-v1')||'{}');
  if(Object.hasOwn(STOPS,prefs.destination)) destination.value=prefs.destination;
  if([...walk.options].some(option=>option.value===prefs.walk)) walk.value=prefs.walk;
  if(tabs.some(tab=>tab.dataset.agency===prefs.agency)) agency=prefs.agency;
} catch {}

function save(){
  try {localStorage.setItem('campus-bus-v1',JSON.stringify({agency,destination:destination.value,walk:walk.value}));} catch {}
}
function syncTimes(now) {
  const interval=15*MINUTE;
  const next=Math.floor(now/interval)*interval+interval;
  const key=serviceDay(now).key;
  if(next===nextChoice&&key===menuDay) return;
  nextChoice=next;
  menuDay=key;
  const selected=Number(departure.value);
  const tomorrowAt=localTime(serviceDay(now,1),0);
  const end=localTime(serviceDay(now,2),0);
  const today=document.createElement('optgroup'), tomorrow=document.createElement('optgroup');
  today.label='Today';
  tomorrow.label='Tomorrow';
  for(let at=next;at<end;at+=interval) {
    (at<tomorrowAt?today:tomorrow).append(new Option(clock.format(at),String(at)));
  }
  departure.replaceChildren(new Option('Now','0'),...[today,tomorrow].filter(group=>group.children.length));
  departure.value=selected>=next&&selected<end?String(selected):'0';
}
function make(tag,name,text) {
  const el=document.createElement(tag);
  el.className=name;
  el.textContent=text;
  return el;
}
function render() {
  const now=Date.now();
  syncTimes(now);
  clockDisplay.textContent=clock.format(now)+' PT';
  clockDisplay.dateTime=new Date(now).toISOString();
  const after=Number(departure.value);
  const start=Math.max(now,after);
  const day=serviceDay(start);
  const {rows,best}=departures(timetable,{destination:destination.value,agency,start,walk:Number(walk.value),now});
  const notes=['Scheduled times · Pacific'];
  if(after) notes.push(dateLabel.format(start)+' from '+clock.format(start));
  const supported=STOPS[destination.value];
  if(agency!=='trimet'&&supported.otter) notes.push(shuttlePlan(day).label);
  if(agency!=='otter'&&supported.trimet&&loaded&&(!timetable||day.key>timetable.end||day.key<timetable.start)) {
    notes.push('TriMet schedule unavailable for this date');
  }
  status.textContent=notes.join(' · ');
  if (!rows.length) {
    const detail=!loaded&&supported.trimet&&agency!=='otter' ? 'Loading schedules…' :
      agency!=='all'&&!supported[agency] ? 'This service has no timed campus departures to the selected stop. Try All buses or another destination.' :
      'No scheduled departures found for this selection. Check the operator’s service page for current information.';
    board.replaceChildren(make('li','empty',detail));
    return;
  }
  board.replaceChildren(...rows.map(row=>{
    const service=SERVICE[row.kind];
    const minute=Math.ceil((row.at-now)/MINUTE);
    const nearby=!after&&minute<120;
    const time=make('div','time',nearby?(minute<1?'Now':minute+' min'):clock.format(row.at));
    const sameDay=serviceDay(row.at).key===serviceDay(now).key;
    if(nearby||!sameDay) time.append(make('span','small',sameDay?clock.format(row.at):dateLabel.format(row.at)));
    const info=make('div','trip','');
    info.append(make('div','line',service.name));
    info.append(make('span','meta','Board at '+service.board));
    info.append(make('span','small',service.note));
    info.append(make('span','meta',row.arrival===null?'Get off at '+row.stop+' · arrival time unavailable':
      'Arrive '+clock.format(row.arrival)+' · '+row.stop));
    if(row.tooSoon) info.append(make('span','badge','Too soon for your walk'));
    else if(row===best) info.append(make('span','badge','Earliest scheduled arrival'));
    const li=make('li','row '+row.kind+(row.tooSoon?' too-soon':row===best?' best':''),'');
    li.append(time,info);
    return li;
  }));
}
function syncTabs(){
  for(const tab of tabs) tab.setAttribute('aria-pressed',String(tab.dataset.agency===agency));
}
for(const tab of tabs) tab.addEventListener('click',()=>{agency=tab.dataset.agency;syncTabs();save();render();});
for(const input of [destination,walk]) input.addEventListener('change',()=>{save();render();});
departure.addEventListener('change',render);
syncTabs();
render();
fetch('./trimet.json').then(response=>{
  if(!response.ok) throw Error('Timetable unavailable');
  return response.json();
}).then(data=>{timetable=data;}).catch(()=>{}).finally(()=>{loaded=true;render();});
setInterval(()=>{if(!document.hidden) render();},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden) render();});
if('serviceWorker' in navigator&&location.protocol==='https:') navigator.serviceWorker.register('./sw.js').catch(()=>{});
