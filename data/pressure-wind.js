// GFS pressure surfaces move with the weather. Interpolate horizontal
// components at their hourly geopotential heights, not a fixed hPa/altitude map.
const pressureWind = (() => {
  const pressures = [1000,975,950,925,900,875,850,825,800,750,700];
  const variables = ['surface_pressure','wind_speed_10m','wind_direction_10m',
    ...pressures.flatMap(p=>['wind_speed','wind_direction','geopotential_height'].map(name=>name+'_'+p+'hPa'))];

  async function fetchProfile(resort, signal) {
    // nan disables DEM downscaling. The response elevation is model terrain.
    const query = new URLSearchParams({
      latitude:resort.lat, longitude:resort.lon, elevation:'nan', cell_selection:'nearest',
      timezone:'Asia/Tokyo', forecast_days:7, models:'gfs_global',
      wind_speed_unit:'kmh', hourly:variables.join(',')
    });
    const response = await fetch('https://api.open-meteo.com/v1/forecast?'+query,{signal});
    if(!response.ok)throw new Error('GFS HTTP '+response.status);
    return response.json();
  }

  function columns(data) {
    const map=new Map();
    const h=data?.hourly, units=data?.hourly_units;
    if(data?.utc_offset_seconds!==32400 || !Number.isFinite(data.elevation) ||
       !Array.isArray(h?.time) || units?.surface_pressure!=='hPa')return map;
    const ground=data.elevation+10;
    for(const [i,stamp] of h.time.entries()){
      const surface=h.surface_pressure?.[i];
      if(!Number.isFinite(surface))continue;
      const profile=[];
      function add(z, suffix){
        const speed='wind_speed_'+suffix, direction='wind_direction_'+suffix;
        if(units[speed]!=='km/h'||units[direction]!=='°')return;
        const v=windVector(h[speed]?.[i],h[direction]?.[i]);
        if(Number.isFinite(v.speed))profile.push({z,surface:suffix==="10m",...v});
      }
      add(ground,'10m');
      for(const p of pressures){
        const key='geopotential_height_'+p+'hPa', z=h[key]?.[i];
        // Ignore below-ground fields (some providers extrapolate these).
        if(p>=surface || units[key]!=='m' || !Number.isFinite(z) || z<=ground)continue;
        add(z,p+'hPa');
      }
      map.set(stamp,profile);
    }
    return map;
  }

  function atHeight(profile,z) {
    if(!profile?.length || !Number.isFinite(z))return {};
    // A valley below the model grid cannot be interpolated from pressure levels.
    const ground=profile[0];
    if(ground.surface && z<ground.z)
      return {...windVector(ground.speed,ground.bearing),surfaceFallback:true};
    const i=profile.findIndex(point=>point.z>=z);
    if(i<0)return {};
    const b=profile[i];
    if(b.z===z)return windVector(b.speed,b.bearing);
    const a=profile[i-1];
    // No extrapolation or interpolation across large holes in the sounding.
    if(!a || b.z-a.z>600 || b.z<=a.z)return {};
    const f=(z-a.z)/(b.z-a.z);
    const east=a.east+(b.east-a.east)*f, south=a.south+(b.south-a.south)*f;
    const speed=Math.hypot(east,south);
    if(speed<0.05)return windVector(0,0);
    return {speed,bearing:(Math.atan2(-east,south)*180/Math.PI+360)%360,east,south};
  }
  return {fetchProfile,columns,atHeight};
})();

// The site uses 30 and 50 km/h as planning thresholds, not lift limits.
function windAlert(speed) {
  if(!Number.isFinite(speed))return '';
  return speed>=50?'high':speed>=30?'watch':'';
}

function windAlertText(level) {
  return level==='high'?wording('強風','High wind','強風'):
    level==='watch'?wording('注意','Watch','注意'):'';
}
