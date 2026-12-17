const { test }=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const src=require("node:fs").readFileSync(require.resolve("../data/mountain.js"),"utf8");
test("terrain cache shares pending work, retries errors and evicts the oldest mesh",async()=>{
  let calls=0;
  const loadTerrain=async id=>{
    if(++calls===1) throw Error("temporary");
    return {id};
  };
  const mesh=vm.runInNewContext(src.slice(src.indexOf("const meshes"),src.indexOf("async function loadTerrain"))+"terrainMesh",
      {loadTerrain,buildMesh:x=>x});
  await assert.rejects(mesh("a"));
  const pending=mesh("a");
  assert.equal(mesh("a"),pending);
  for(const id of ["b","c","d","e"]) await mesh(id);
  assert.notEqual(mesh("a"),pending);
  assert.equal(calls,7);
});
test("raymarcher reuses depth and image buffers until a resize",()=>{
  const ctx={createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),putImageData(){}};
  const canvas={clientWidth:32,clientHeight:32,getContext:()=>ctx,getBoundingClientRect:()=>({})};
  const view={canvas,labels:[],wind:{schedule(){}},needle:{style:{}},pitch:.63,yaw:0,zoom:1};
  const draw=vm.runInNewContext(src.slice(src.indexOf("function sample"),src.indexOf("function attachWind"))+"paint",
    {N:2,last:1,clamp:(v,min,max)=>Math.min(max,Math.max(v,min)),SNOW_BANDS:{day:[10,20,40]}});
  const render=()=>draw(view,{low:1,high:3,scale:.2,heights:[1,2,2,3],shade:[1,1,1,1]},
    {values:[{snow:0},{snow:1},{snow:2}]},[1,2,3],false,true);
  render();
  const {image,depth}=view;
  render();
  assert.equal(view.image,image);
  assert.equal(view.depth,depth);
  canvas.clientWidth=48;
  render();
  assert.equal(view.depth.length,48*32);
  assert.equal(view.image.width,48);
});
