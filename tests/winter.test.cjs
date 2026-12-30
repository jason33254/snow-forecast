const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const {lookup,corners}=require("../data/winter");
const {readCoverage}=require("../data/trail-forecast");
const bounds=readCoverage(fs.readFileSync("data/terrain/coverage.csv","utf8"));

// Match build_winter.extent at the centre latitude, including fractional tiles.
function winterSide(id){
  const {width,y,z}=bounds.get(id),tiles=2**z;
  const centreY=Math.PI*(1-2*(y+width/2)/tiles);
  const metres=2*Math.PI*6378137*width/tiles/Math.cosh(centreY);
  return Math.round(metres/10);
}

test("winter catalog dates match the Sentinel source and shipped JPEGs",()=>{
  const files=new Set(fs.readdirSync("data/terrain/winter"));
  for(const {id,pref} of require("../snow_data.json").resorts){
    const scene=lookup(id);
    if(["Hokkaido","Aomori","Iwate","Akita","Yamagata","Miyagi","Fukushima",
        "Niigata","Nagano","Toyama","Ishikawa","Gifu","Saitama"].includes(pref))
      assert.ok(scene,`Missing winter imagery for ${id} in ${pref}`);
    if(!scene)continue;
    assert.ok(bounds.has(id),id);
    assert.match(scene.scene,/^S2[ABC]_\d{2}[A-Z]{3}_\d{8}_\d+_L2A$/);
    assert.equal(scene.date.replaceAll("-",""),scene.scene.split("_")[2]);
    assert.equal(new Date(scene.date).toISOString().slice(0,10),scene.date);
    assert.match(scene.date,/^\d{4}-(12|01|02|03)-/);
    assert.ok(scene.credit.endsWith("/"+scene.scene));
    assert.equal(scene.attribution,"Contains modified Copernicus Sentinel data "+scene.date.slice(0,4));
    assert.ok(files.delete(scene.url.split("/").pop()),id+" "+pref);
    const jpg=fs.readFileSync(scene.url);
    assert.equal(jpg.readUInt16BE(0),0xffd8,id);
    assert.equal(jpg.readUInt16BE(jpg.length-2),0xffd9,id);
    assert.ok(jpg.length<160*1024,id);
    // Baseline JPEG SOF0 stores height and width after the precision byte.
    const start=jpg.indexOf(Buffer.from([0xff,0xc0]));
    assert.ok(start>0,id);
    const side=jpg.readUInt16BE(start+5);
    assert.equal(side,jpg.readUInt16BE(start+7),id);
    assert.ok(side>=100&&side<=960,id);
    assert.equal(side,winterSide(id),id+" winter grid");
  }
  assert.deepEqual([...files],[]);
  assert.equal(lookup("sahoro").date,"2026-02-25");
  assert.equal(lookup("appi").date,"2023-03-08");
  assert.equal(lookup("moya_hills").date,"2026-03-02");
  assert.equal(lookup("hakuba_goryu").date,"2024-02-14");
  // MAP-016. Recheck local contrast and trail overlays before replacing these scenes.
  assert.equal(lookup("nakayama_toge").date,"2025-01-26");
  assert.equal(lookup("bibai").date,"2026-02-25");
  assert.equal(lookup("taiheizan_opas").date,"2023-03-08");
  assert.equal(lookup("sayama").date,"2018-01-23");
  for(const id of ["missing_resort","constructor","../appi",null])assert.equal(lookup(id),null);
});

test("local winter scene reviews match the published crops",()=>{
  const records=fs.readFileSync("tools/reviews/winter-scenes.csv","utf8").trim().split(/\r?\n/);
  assert.equal(records.shift(),"id,scene,date_jst,cloud_shadow_invalid_pct,snow_ice_pct,cells");
  const remaining=new Set([...bounds.keys()].filter(id=>lookup(id)));
  for(const record of records){
    const [id,scene,date,obstructionPct,snowPct,cellCount]=record.split(",");
    const obstructed=Number(obstructionPct),snow=Number(snowPct);
    assert.ok(remaining.delete(id),id);
    assert.equal(scene,lookup(id).scene,id);
    assert.equal(date,lookup(id).date,id);
    assert.ok(obstructionPct && obstructed>=0 && snow>0 && snow+obstructed<=100.01,id);
    // Each 20 m SCL cell spans two RGB pixels. Side lengths round independently.
    const cellsAcross=Math.sqrt(Number(cellCount));
    assert.ok(Number.isInteger(cellsAcross) && Math.abs(2*cellsAcross-winterSide(id))<=1,id+" SCL grid");
  }
  assert.deepEqual([...remaining],[]);
});

test("Leaflet places the winter overlay on the same fractional tile grid as the 3D mesh",()=>{
  const map={unproject:([x,y],z)=>[x/256,y/256,z]};
  for(const [id,b] of bounds){
    if(!lookup(id))continue;
    const [nw,se]=corners(b,map);
    assert.deepEqual(nw,[b.x,b.y,b.z]);
    assert.deepEqual(se,[b.x+b.width,b.y+b.width,b.z]);
  }
});
