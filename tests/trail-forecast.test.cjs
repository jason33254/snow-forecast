const {test}=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {readCoverage,project,nearest}=require("../data/trail-forecast.js");

test("every terrain sheet has a usable reference for the flat overlay",()=>{
  const coverage=readCoverage(readFileSync(require.resolve("../data/terrain/coverage.csv"),"utf8"));
  const routes=require("../data/terrain/routes.json");
  for(const id of Object.keys(routes)){
    const b=coverage.get(id);
    assert.ok(b && b.width>0 && b.z>0 && b.x>0 && b.y>0,id);
  }
});

test("tile coordinates track pan and zoom without using the resort pin as origin",()=>{
  const bounds=readCoverage("resort,z,tile_x,tile_y,width_tiles,ids\r\narea,11,10.5,20.25,0.25,abc\r\n").get("area");
  assert.deepEqual(project(bounds,11,{x:2600,y:5100}),{left:88,top:84,size:64});
  assert.deepEqual(project(bounds,12,{x:5200,y:10200}),{left:176,top:168,size:128});
});

test("run picking follows the closest segment and ignores blank map space",()=>{
  const runs=[{xyz:[[0,0],[0,0],[1,1]]},{xyz:[[0,0.1],[1,1.1]]}];
  assert.equal(nearest(runs,.5,.51,.09),0);
  assert.equal(nearest(runs,.5,.59,.09),1);
  assert.equal(nearest(runs,1.5,1.5,.1),-1);
  assert.equal(nearest([],0,0,.1),-1);
});
