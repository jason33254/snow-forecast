// Open-Meteo uses meteorological bearings (the direction the wind comes from).
function windVector(speed, bearing) {
  if (!Number.isFinite(speed) || speed < 0 || (speed && !Number.isFinite(bearing))) return {};
  const a = (bearing || 0) * Math.PI / 180;
  return {speed, bearing, east:-speed*Math.sin(a), south:speed*Math.cos(a)};
}

function wording(zh,en,ja) {
  return {zh,en,ja}[state.lang] || en;
}

function windText(value) {
  const {speed,bearing}=value;
  if (!Number.isFinite(speed)) return '—';
  if (!speed) return wording('靜風','Calm','静穏');
  const names=wording(['北','東北','東','東南','南','西南','西','西北'],
    ['N','NE','E','SE','S','SW','W','NW'],['北','北東','東','南東','南','南西','西','北西']);
  return names[Math.round(bearing/45)%8]+' '+(state.unit==='imperial'
    ? Math.round(speed/1.609344)+' mph' : Math.round(speed)+' km/h');
}

function condition(v) {
  const code=v.code;
  if ([95,96,99].includes(code)) return 'storm';
  if ([56,57,66,67].includes(code)) return 'ice';
  if (v.snow>0 && v.rain) return 'mixed';
  if (v.snow>0) return 'snow';
  if (v.rain) return 'rain';
  if ([71,73,75,77,85,86].includes(code)) return 'snow';
  if ([51,53,55,61,63,65,80,81,82].includes(code)) return 'rain';
  if ([45,48].includes(code)) return 'fog';
  if (code===3) return 'cloud';
  if (code===2) return 'part';
  if (code===0 || code===1) return v.isDay===0?'moon':'sun';
  return v.snow===0 && v.rainComplete?'dry':'unknown';
}

function weatherIcon(v, caption=false) {
  const kind=condition(v);
  const names={
    sun:['晴','Clear','晴れ'],moon:['晴夜','Clear night','晴夜'],part:['晴間多雲','Partly cloudy','晴れ時々曇り'],
    cloud:['陰天','Overcast','曇り'],fog:['霧','Fog','霧'],rain:['雨','Rain','雨'],
    mixed:['雨和雪','Rain + snow','雨と雪'],snow:['雪','Snow','雪'],storm:['雷雨','Storm','雷雨'],
    ice:['凍雨','Freezing rain','着氷性の雨'],dry:['無降水','Dry','降水なし'],unknown:['資料不足','Unknown','不明']
  };
  const label=wording(...names[kind]);
  const sun='<g stroke="#f5af25" stroke-width="2.4"><circle cx="16" cy="16" r="6" fill="#ffd369"/><path d="M16 3v3m0 20v3M3 16h3m20 0h3M7 7l2 2m14 14 2 2M7 25l2-2M23 9l2-2"/></g>';
  const moon='<path d="M21 4A13 13 0 1 0 28 23Q11 23 21 4" fill="#ffdf86"/>';
  const cloud='<path d="M8 19a6 6 0 0 1-.5-12 8.5 8.5 0 0 1 16 2 5 5 0 1 1 .5 10Z" fill="#def1ff" stroke="#7aa6c6" stroke-width="1.25"/>';
  const flake=x=>'<path transform="translate('+x+' 25)" stroke="var(--flake)" stroke-width="2" d="M0-4v8M-3.5-2l7 4m0-4-7 4"/>';
  const rain='<path stroke="#42aafa" stroke-width="2.7" d="M10 23l-2 5m8-5-2 5m8-5-2 5"/>';
  const icons={sun,moon,part:'<g transform="translate(1,-2) scale(.7)">'+(v.isDay===0?moon:sun)+'</g><g transform="translate(0,7)">'+cloud+'</g>',
    cloud:'<g transform="translate(0,4)">'+cloud+'</g>',fog:cloud+'<path stroke="#8eb7c9" stroke-width="2" d="M6 23h20M9 28h14"/>',
    snow:cloud+flake(10)+flake(22),rain:cloud,mixed:cloud+flake(22)+'<path stroke="#42aafa" stroke-width="2.8" d="M12 23l-2 5"/>',
    storm:cloud+'<path fill="#ffb733" d="M16 15h6l-5 6h4l-10 10 3-8H9Z"/>',
    ice:cloud+rain+'<path stroke="var(--flake)" stroke-width="2" d="M6 31h18"/>',
    dry:'<path stroke="currentColor" stroke-width="2.5" d="M8 16h16"/>',
    unknown:'<text x="16" y="24" fill="currentColor" font-size="23" text-anchor="middle">?</text>'};
  const svg='<svg class="wx-icon" role="img" aria-label="'+label+'" viewBox="0 0 32 32" fill="none" stroke-linecap="round"><title>'+label+'</title>'+icons[kind]+(kind==='rain'?rain:'')+'</svg>';
  return caption ? svg+' '+label : svg;
}
