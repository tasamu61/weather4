'use strict';
const $ = id => document.getElementById(id);
const yokohama = {lat:35.44, lon:139.64, name:'横浜'};
let request = 0, searchRequest = 0, offset = 0, mode = '2+2', dataCache = null;
let place = yokohama;
try {
    const saved = JSON.parse(localStorage.getItem('weather4.place'));
    if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lon) && typeof saved.name === 'string') place = saved;
} catch(e) {}
const modes = {'2+2': [2,2], '7': [0,7], '2+7': [2,7]};
function shift(date, n) {
    const d = new Date(date+'T12:00:00Z');
    d.setUTCDate(d.getUTCDate()+n);
    return d.toISOString().slice(0,10);
}
function todayAt(zone) {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
    const get = type => parts.find(p=>p.type===type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
}
function weather(code, day) {
    if (code === 0) return day ? '☀️' : '🌙';
    if (code === 1 || code === 2) return day ? '🌤️' : '☁️';
    if (code === 3) return '☁️';
    if ([45,48].includes(code)) return '🌫️';
    if (code >= 51 && code <= 57) return '🌦️';
    if (code >= 61 && code <= 67 || code >= 80 && code <= 82) return '🌧️';
    if (code >= 71 && code <= 77 || code >= 85 && code <= 86) return '❄️';
    if (code >= 95) return '⛈️';
    return '–';
}
function render(data) {
    const h = data.hourly;
    const days = new Map();
    h.time.forEach((time,i) => {
        const [date, clock] = time.split('T');
        if (Number(clock.slice(0,2)) % 3 !== 0) return;
        if (!days.has(date)) days.set(date, []);
        days.get(date).push({hour:Number(clock.slice(0,2)), temp:h.temperature_2m[i], code:h.weather_code[i], day:h.is_day[i]});
    });
    const today = todayAt(data.timezone);
    const [past,future] = modes[mode];
    const start = shift(today,offset-past), end = shift(today,offset+future-1);
    for (const date of days.keys()) if(date<start || date>end) days.delete(date);
    const height = 20+days.size*82;
    const temps = [...days.values()].flat().map(p=>p.temp).filter(Number.isFinite);
    if (!temps.length) throw new Error('気温データがありません');
    const min = Math.min(...temps), max = Math.max(...temps);
    const range = Math.max(10, max-min);
    const x = hour => 72 + hour/3*42;
    const y = t => 72-(t-min)/range*32;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 ${height}" role="img" aria-label="3時間毎の天気と気温">`;
    for(let j=0;j<8;j++) {
        s += `<text x="${x(j*3)}" y="14" text-anchor="middle" font-size="11" fill="#526477">${String(j*3).padStart(2,'0')}時</text><path d="M${x(j*3)} 20V${height}" stroke="#e5e7eb"/>`;
    }
    [...days.entries()].forEach(([date,points],i)=>{
        const d = new Date(date+'T12:00:00Z');
        const label = `${d.getUTCMonth()+1}/${d.getUTCDate()}`;
        const weekday = '日月火水木金土'[d.getUTCDay()];
        const color = date<today?'#64748b':'#d97706';
        s += `<g transform="translate(0,${20+i*82})">`;
        if(date===today) s += '<rect width="390" height="82" fill="#eff6ff" fill-opacity=".7"/>';
        s += `<path d="M0 0H390" stroke="#dbe2ea"/><text x="3" y="25" font-size="14" font-weight="bold">${label}</text><text x="3" y="41" font-size="11">(${weekday})</text><text x="3" y="58" font-size="10" fill="#64748b">${date===today?'今日':date<today?'過去':'予報'}</text>`;
        let path='', started=false;
        points.forEach(p=>{if(!Number.isFinite(p.temp)){started=false;return;}path+=`${started?'L':'M'}${x(p.hour)} ${y(p.temp)} `;started=true;});
        s += `<path d="${path}" fill="none" stroke="${color}" stroke-width="1.8"/>`;
        points.forEach(p=>{
            const px=x(p.hour);
            s += `<text x="${px}" y="20" text-anchor="middle" font-size="17">${weather(p.code,p.day)}</text>`;
            if(Number.isFinite(p.temp)) s += `<circle cx="${px}" cy="${y(p.temp)}" r="2.4" fill="${color}"/><text x="${px}" y="${y(p.temp)-7}" text-anchor="middle" font-size="12" fill="#243344">${Math.round(p.temp)}°</text>`;
        });
        s+='</g>';
    });
    $('chart').innerHTML=s+'</svg>';
}
function update() {
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    $('prev').disabled = offset<=-28;
    $('next').disabled = offset>=9;
    if(dataCache) {
        try {render(dataCache);} catch(e) {$('status').textContent=e.message;}
    }
}
async function load(selected) {
    const id=++request;
    place=selected;
    offset=0;
    dataCache=null;
    $('place').textContent=place.name;
    $('status').textContent='取得中…';
    $('chart').replaceChildren();
    update();
    try {
        const q=new URLSearchParams({latitude:place.lat,longitude:place.lon,hourly:'temperature_2m,weather_code,is_day',past_days:30,forecast_days:16,timezone:'auto'});
        const res=await fetch('https://api.open-meteo.com/v1/forecast?'+q);
        if(!res.ok) throw new Error('HTTP '+res.status);
        const data=await res.json();
        if(id!==request)return;
        dataCache=data;
        $('status').textContent='3時間毎・℃ ／ 過去はモデル値 ／ 現地時刻';
        update();
        try {localStorage.setItem('weather4.place',JSON.stringify(place));} catch(e) {}
    } catch(e) {if(id===request)$('status').textContent='取得できませんでした。再読み込みしてください。';}
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;update();}));
$('prev').addEventListener('click',()=>{if(offset>-28)offset--;update();});
$('next').addEventListener('click',()=>{if(offset<9)offset++;update();});
$('today').addEventListener('click',()=>{offset=0;update();});
let candidates=[];
$('search').addEventListener('submit',async e=>{
    e.preventDefault();
    const id=++searchRequest;
    $('results').hidden=true;
    $('status').textContent='地名検索中…';
    try {
        const q=new URLSearchParams({name:$('query').value.trim(),count:20,language:'ja',format:'json'});
        const res=await fetch('https://geocoding-api.open-meteo.com/v1/search?'+q);
        if(!res.ok)throw new Error('HTTP '+res.status);
        const data=await res.json();
        if(id!==searchRequest)return;
        candidates=(data.results||[]).map(p=>({lat:p.latitude,lon:p.longitude,name:[...new Set([p.country,p.admin1,p.admin2,p.name].filter(Boolean))].join(' / ')}));
        $('results').replaceChildren(new Option('地点を選択',''));
        candidates.forEach((p,i)=>$('results').add(new Option(p.name,String(i))));
        $('results').hidden=!candidates.length;
        $('status').textContent=candidates.length?'検索候補から地点を選択してください':'該当する地点がありません';
    } catch(e) {if(id===searchRequest)$('status').textContent='地名検索に失敗しました';}
});
$('results').addEventListener('change',()=>{
    if($('results').value==='')return;
    const selected=candidates[Number($('results').value)];
    $('results').hidden=true;
    if(selected)load(selected);
});
$('loc').addEventListener('click',()=>{
    if(!navigator.geolocation){$('status').textContent='現在地取得に対応していません';return;}
    const id=++request;
    ++searchRequest;
    $('results').hidden=true;
    $('status').textContent='現在地を取得中…';
    navigator.geolocation.getCurrentPosition(p=>{if(id===request)load({lat:p.coords.latitude,lon:p.coords.longitude,name:'現在地'});},()=>{if(id===request)$('status').textContent='現在地を取得できませんでした';},{timeout:10000});
});
load(place);
