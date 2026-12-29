const {test} = require("node:test");
const assert = require("node:assert/strict");
const {derive,seal,unseal} = require("../data/plan-cloud.js");
const code = JSON.stringify({format:"japan-snow-plans-v1",plans:{saved:[],trips:[],stays:[{name:"札幌 · 旅行 🗻"}]}});
const password = "demo-only-旅行-123";
test("portable backup round trips unicode and has independent random versions", async () => {
  const keys = await derive(password);
  assert.equal(keys.key.extractable, false);
  const a = await seal(code,keys), b = await seal(code,keys);
  assert.notEqual(a,b);
  assert.ok(!a.includes(password) && !a.includes("札幌"));
  assert.equal(await unseal(a,password),code);
  assert.equal(await unseal(b,password),code);
});
test("cloud backup refuses an incomplete file, incorrect password and modified contents", async () => {
  await assert.rejects(derive("short"));
  const a = await seal(code,await derive(password));
  await assert.rejects(unseal(a,password+"!"));
  await assert.rejects(unseal(a.slice(0,-12),password));
  await assert.rejects(unseal(a.slice(0,-8)+(a.at(-8)==="B"?"A":"B")+a.slice(-7),password));
  await assert.rejects(unseal(code,password));
});

test("an optional synced folder gets distinct encrypted files and skips an empty plan", async()=>{
  const api=require("../data/plan-cloud.js");
  const nodes={}, files=new Map();
  const node=id=>nodes[id]??={addEventListener(){},value:""};
  const env={window:global.window,document:global.document,wording:global.wording,storageKey:global.storageKey};
  try{
    global.document={getElementById:node};
    global.wording=(_,en)=>en;
    global.storageKey="japan-snow-plans-v1";
    global.window={showDirectoryPicker:async()=>({
      getFileHandle:async name=>({
        createWritable:async()=>({
          write:async data=>{files.set(name,data)},
          close:async()=>{}
        })
      })
    })};
    let raw=JSON.stringify(JSON.parse(code).plans);
    api.install({read:()=>raw,current:()=>raw,tripCopy:s=>!!JSON.parse(s).stays?.length});
    node("cloud-password").value=password;
    await node("cloud-folder").onclick();
    assert.equal(files.size,1);
    assert.equal(node("cloud-password").value,"");
    const first=[...files.values()][0];
    assert.equal(await unseal(first,password),code);
    raw=JSON.stringify({saved:[],trips:[],stays:[{name:"another"}]});
    api.saved();
    await new Promise(r=>setTimeout(r,1200));
    assert.equal(files.size,2);
    assert.equal([...files.values()][0],first);
    raw=JSON.stringify({saved:[],trips:[]});
    api.saved();
    await new Promise(r=>setTimeout(r,1200));
    assert.equal(files.size,2);
    assert.match(node("cloud-activity").textContent,/Skipped/);
    node("cloud-stop").onclick();
  }finally{Object.assign(global,env)}
});
