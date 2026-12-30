const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const {plan}=require("../data/aerial");
const {readCoverage,project}=require("../data/trail-forecast");
const bounds=readCoverage(fs.readFileSync("data/terrain/coverage.csv","utf8"));

test("save-data, slower connections and constrained hardware override pixel density",()=>{
  const navigator={hardwareConcurrency:8},window={devicePixelRatio:3};
  let phone=false;
  const {quality}=vm.runInNewContext(fs.readFileSync("data/aerial.js","utf8")+"\nresortAerial",{
    navigator,window,matchMedia:()=>({matches:phone})
  });
  assert.equal(quality(),960);
  phone=true;
  assert.equal(quality(),480);
  navigator.connection={saveData:true};
  assert.equal(quality(),256);
  phone=false;
  navigator.connection={effectiveType:"slow-2g"};
  assert.equal(quality(),256);
  navigator.connection={};
  navigator.hardwareConcurrency=2;
  assert.equal(quality(),256);
});

test("aerial crops stay inside a bounded grid aligned with every 2D trail square",()=>{
  const meshes=Object.keys(require("../data/terrain/routes.json"));
  // The indoor Sayama venue has an exterior photo extent but no mountain mesh.
  assert.deepEqual([...bounds.keys()].sort(),[...meshes,"sayama"].sort());
  for(const area of bounds.values()){
    for(const [side,budget] of [[256,4],[480,9],[960,25]]){
      const grid=plan(area,side);
      assert.ok(grid.parts.length<=budget);
      assert.equal(new Set(grid.parts.map(tile=>tile.url)).size,grid.parts.length);
      assert.ok(grid.sx>=0&&grid.sy>=0&&grid.sx+grid.size<=256*grid.cols&&grid.sy+grid.size<=256*grid.rows);
      const [z,x,y]=grid.parts[0].url.match(/(\d+)\/(\d+)\/(\d+)\.jpg$/).slice(1).map(Number);
      assert.deepEqual(project(area,z,{x:x*256,y:y*256}),{left:grid.sx,top:grid.sy,size:grid.size});
    }
  }
  assert.equal(plan(bounds.get("sahoro"),480).parts.length,9);
  assert.throws(()=>plan(null,480));
  assert.throws(()=>plan({...bounds.get("sahoro"),width:Infinity},480));
});

function harness(rejectTile=false){
  let active=0,peak=0,closed=0,drawn=0;
  const canvases=[];
  const api=vm.runInNewContext(fs.readFileSync("data/aerial.js","utf8")+"\nresortAerial",{
    document:{createElement(){
      const canvas={getContext:()=>({drawImage(){drawn++;},getImageData:(x,y,width,height)=>({width,height})})};
      canvases.push(canvas);
      return canvas;
    }},
    setTimeout,clearTimeout,
    async fetch(url,{signal}){
      active++;
      peak=Math.max(active,peak);
      await new Promise(resolve=>setImmediate(resolve));
      active--;
      return {ok:!signal.aborted&&!rejectTile,blob:async()=>({})};
    },
    createImageBitmap:async()=>({width:256,height:256,close(){closed++;}})
  });
  return {api,canvases,counts:()=>({peak,closed,drawn})};
}
test("photo loader is dormant until selected, caps parallel work and releases decoded tiles",async()=>{
  const {api,canvases,counts}=harness();
  assert.equal(canvases.length,0);
  const image=await api.load(bounds.get("sahoro"),480,new AbortController());
  assert.deepEqual(image,{width:480,height:480});
  assert.deepEqual(counts(),{peak:3,closed:9,drawn:10});
  assert.ok(canvases.every(c=>!c.width));
});
test("a missing tile or navigation cancellation never publishes a partial image",async()=>{
  for(const rejectTile of [true,false]){
    const {api,canvases,counts}=harness(rejectTile);
    const request=new AbortController();
    const work=api.load(bounds.get("sahoro"),480,request);
    if(!rejectTile)request.abort();
    await assert.rejects(work);
    assert.ok(request.signal.aborted);
    assert.equal(counts().drawn,0);
    assert.ok(canvases.every(c=>!c.width));
  }
});
