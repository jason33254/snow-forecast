const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync} = require("node:fs");
const {runInNewContext} = require("node:vm");

const script = readFileSync(require.resolve("../data/personal-dashboard.js"), "utf8");
const resorts = [{id:"niseko",pref:"Hokkaido"}, {id:"appi",pref:"Iwate"}];
const first = {date:"2027-01-17",resort:"niseko"};
const second = {date:"2027-01-18",resort:"appi"};

function dashboard(today="2027-01-16") {
  // Keep the card folded to exercise map selection independently of forecast markup.
  const state = {view:"explorer", allResorts:resorts, resorts, requestedOpenOnly:true, openingTime:1, selectedId:null,
    get openOnly(){return this.requestedOpenOnly && !!this.openingTime;}};
  const personal = {trips:[second,first],saved:[]};
  const buttons = [{hidden:true,dataset:{}}];
  const ui = runInNewContext(script + "\npersonalDashboard", {
    state, personal, queueMicrotask, japanDate:(offset=0)=>new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10),
    setOpeningFilter(open){state.requestedOpenOnly=open;state.resorts=state.openOnly?state.openResorts:state.allResorts;}, journeys:{home(){},unassigned:()=>[]},
    localStorage:{getItem:()=>"1"}, t:key=>key, wording:text=>text,
    selectedMapStamp:()=>state.date, getResortTitle:r=>r.id, parseDateInfo:date=>({short:date.slice(5)}),
    document:{querySelectorAll:()=>buttons,getElementById:()=>({append(){},replaceChildren(){},setAttribute(){},classList:{toggle(){},remove(){}}})},
    selectPrefecture(pref){ state.selectedPref=pref; },
    syncTripTimeline(date){ state.date=date; }
  });
  state.openResorts=resorts;
  state.allDates = [first.date,second.date];
  return {state,personal,render:ui.render,updateReturn:ui.updateReturn,button:buttons[0]};
}

test("the earliest visit sets resort, prefecture and date once, preserving manual browsing", async()=>{
  const {state,personal,render} = dashboard();
  await render();
  assert.deepEqual([state.selectedId,state.selectedPref,state.date], ["niseko","Hokkaido",first.date]);
  state.selectedId = "appi";
  state.selectedPref = "Iwate";
  await render();
  assert.deepEqual([state.selectedId,state.selectedPref], ["appi","Iwate"]);
  personal.trips = [];
  await render();
  assert.equal(state.selectedId,"appi");
});

test("a delayed opening report can focus a visible visit without widening the filter", async()=>{
  const {state,render} = dashboard();
  state.openingLoading = true;
  state.openingTime = null;
  await render();
  assert.equal(state.selectedId,null);
  state.openingLoading = false;
  state.openingTime = 1;
  await render();
  assert.equal(state.selectedId,"niseko");
  assert.equal(state.openOnly,true);
});

test("a filtered visit still sets the date and clears the previous automatic selection", async()=>{
  const {state,personal,render} = dashboard();
  state.manualOpening = true;
  state.resorts = [resorts[0]];
  await render();
  personal.trips = [second];
  await render();
  assert.deepEqual([state.selectedId,state.selectedPref,state.date,state.openOnly], [null,null,second.date,true]);
});

test("only the latest pending visit can focus the map, and removing it clears the automatic selection", async()=>{
  const {state,personal,render} = dashboard();
  render();
  personal.trips = [second];
  await render();
  assert.deepEqual([state.selectedId,state.selectedPref,state.date], ["appi","Iwate",second.date]);
  personal.trips = [];
  await render();
  assert.deepEqual([state.selectedId,state.selectedPref,state.date], [null,null,undefined]);
});

test("the return shortcut keeps the original visit while browsing and disappears on return", async()=>{
  const {state,personal,render,updateReturn,button} = dashboard();
  await render();
  updateReturn(first.date+"T09:00");
  assert.equal(button.hidden,true);
  state.selectedId = "appi";
  state.selectedPref = "Iwate";
  await render();
  assert.equal(button.hidden,false);
  assert.deepEqual([button.dataset.visit,button.dataset.tripDate], [first.resort,first.date]);
  state.selectedId = first.resort;
  state.selectedPref = "Hokkaido";
  updateReturn(second.date);
  assert.equal(button.hidden,false);
  updateReturn(first.date);
  assert.equal(button.hidden,true);
  state.selectedId = null;
  state.selectedPref = null;
  updateReturn(null);
  assert.equal(button.hidden,false);
  personal.trips = [];
  await render();
  assert.equal(button.hidden,true);
});

test("a trip beyond tomorrow includes resorts without a current opening report", async()=>{
  const {state,personal,render} = dashboard("2027-01-15");
  state.resorts = state.openResorts = [];
  state.openingTime = null;
  await render();
  assert.deepEqual([state.openOnly,state.selectedId,state.selectedPref], [false,"niseko","Hokkaido"]);
  personal.trips = [];
  await render();
  assert.equal(state.openOnly,false);
  state.openingTime = 1;
  assert.equal(state.openOnly,true);
});

test("a manual all-resorts selection survives the next trip update", async()=>{
  const {state,render} = dashboard();
  state.manualOpening=true;
  state.requestedOpenOnly=false;
  await render();
  assert.equal(state.openOnly,false);
});
