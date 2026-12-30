const {test}=require("node:test");
const assert=require("node:assert/strict");
const {legs,place,directions,overlaps}=require("../data/lodging.js");
const a={name:"Hotel A",start:"2026-12-30",end:"2027-01-02"};
const b={name:"Hotel B",start:"2027-01-02",end:"2027-01-05"};
test("use the previous night for departure and the current night after skiing",()=>{
  assert.deepEqual(legs([a,b],"2026-12-30"),{from:undefined,to:a});
  assert.deepEqual(legs([a,b],"2027-01-01"),{from:a,to:a});
  assert.deepEqual(legs([a,b],"2027-01-02"),{from:a,to:b});
  assert.deepEqual(legs([a,b],"2027-01-05"),{from:b,to:undefined});
});
test("same-day hotel changes work without booking two rooms for one night",()=>{
  assert.equal(overlaps(a,b),false);
  assert.equal(overlaps(a,{...b,start:"2027-01-01"}),true);
});
test("driving links send only route endpoints and prefer explicit coordinates",()=>{
  const from=place({...a,notes:"private",confirmed:true,pin:[42.9,140.7]});
  assert.equal(from,"42.9,140.7");
  const dest="Resort A&B 6 日本";
  const url=new URL(directions(from,dest));
  assert.equal(url.searchParams.get("destination"),"Resort A&B 6 日本");
  assert.equal(url.searchParams.get("origin"),from);
  assert.equal(url.searchParams.get("travelmode"),"driving");
  assert(!url.href.includes("private"));
});
const {displayName,results,searchUrl}=require("../data/stay-location.js");
test("use the display name, then address, then a localised label for a valid pin",()=>{
  const pin=[39,141];
  assert.equal(displayName(" Hotel A ","Iwate",pin,"My stay"),"Hotel A");
  assert.equal(displayName("  "," 岩手縣 ",pin,"我的住宿"),"岩手縣");
  assert.equal(displayName("","",pin,"我的住宿"),"我的住宿");
  assert.equal(displayName("","",pin,"宿泊先"),"宿泊先");
  assert.equal(displayName("","",null,"My stay"),"");
  assert.equal(displayName("","",[141,39],"My stay"),"");
  assert.equal(displayName("","a".repeat(150),pin,"My stay").length,120);
});
test("no driving link from plain text, stale pins or invalid coordinates",()=>{
  for(const s of [a,{...a,pin:[39,141]},{...a,pin:[141,39],confirmed:true},{...a,confirmed:true,pin:[null,null]}]){
    assert.equal(place(s),null);
    assert.equal(directions(place(s),"Resort"),null);
    assert.equal(directions("Resort",place(s)),null);
  }
});
test("Japanese search candidates prefer the chosen area and never self-confirm",()=>{
  const feature=(name,state,code="JP",xy=[141,39])=>({properties:{name,state,countrycode:code},geometry:{type:"Point",coordinates:xy}});
  const rows=results({features:[
    feature("A","北海道"),feature("B","岩手県"),feature("C","岩手県","US"),
    feature("D","東京都","JP",[null,39]),feature("E","岩手県")
  ]},new Set(["岩手県"]));
  assert.deepEqual(rows.map(v=>v.name),["B","E","A"]);
  assert.deepEqual(rows[0].pin,[39,141]);
  assert.equal(place(rows[0]),null);
  assert.deepEqual(results({features:[]},new Set()),[]);
  assert.throws(()=>results({},new Set()));
  assert.equal(new URL(searchUrl("A&B 盛岡")).searchParams.get("q"),"A&B 盛岡");
});

const {findPlaces}=require("../data/stay-location.js");
test("Kanronomori official pin works offline in Japanese, English and mixed Maps labels",async()=>{
  for(const name of ["Hotel KANRONOMORI","ホテル甘露の森","ニセコ昆布温泉ホテル甘露の森",
    "ホテル甘露の森 (Hotel KANRONO…","Hotel KANRONOMORI ニセコ昆布温泉ホテル甘露の森","ホテル甘露の森（Hotel Kanro no Mori）"]){
    const [item]=await findPlaces(name,new Set(["北海道"]),true,null,()=>assert.fail("unexpected lookup"));
    assert.equal(item.source,"official");
    assert.deepEqual(item.pin,[42.846507,140.622952]);
    assert.equal(item.local,true);
    assert.equal(place(item),null);
  }
});
test("bilingual lookup retries individual names and never guesses partial matches",async()=>{
  const queries=[];
  const lookup=async url=>{
    const q=new URL(url).searchParams.get("q");
    queries.push(q);
    return {ok:true,json:async()=>({features:q==="Hotel Pine"?[{
      geometry:{type:"Point",coordinates:[140,42]},properties:{countrycode:"JP",name:q}
    }]:[]})};
  };
  const [result]=await findPlaces("ホテルパイン (Hotel Pine)",new Set(),true,null,lookup);
  assert.equal(result.name,"Hotel Pine");
  assert.deepEqual(queries,["ホテルパイン (Hotel Pine)","ホテルパイン","Hotel Pine"]);
  assert.deepEqual(await findPlaces("Hotel KANRONO…",new Set(),true,null,lookup),[]);
  assert.deepEqual(await findPlaces("Hotel KANRONOMORI",new Set(),false,null,lookup),[]);
});

test("show adjacent independent ski days' stays, including the night before arrival",()=>{
  const {stayWindow}=require("../data/lodging.js");
  const days=["2027-01-16","2027-01-17","2027-01-18","2027-01-20"];
  const trips=days.slice(1).map(date=>({date}));
  const list=days.slice(0,2).map((start,i)=>({start,end:days[i+1]}));
  const window=stayWindow(days[1],trips,()=>null,list);
  assert.deepEqual(window.group,list);
  assert.equal(stayWindow(days[1],trips,()=>null,[]).start,days[0]);
  assert.equal(stayWindow(days[1],trips,()=>null,[list[0]]).start,days[1]);
  assert.deepEqual(stayWindow(days[3],trips,()=>null,list).group,[]);
  assert.equal(stayWindow(days[1],trips,d=>d===days[2]?{}:null,[]).end,days[1]);
});

test("Green Leaf and Hilton Niseko resolve locally to separate properties, never the shuttle stops",async()=>{
  for(const name of ["greenleaf","GREENLEAF NISEKO","Green Leaf Niseko","The Green Leaf Niseko Village, Tapestry Collection by Hilton",
    "ザ・グリーンリーフ・ニセコビレッジ タペストリー・コレクション by ヒルトン","二世古綠葉酒店","二世谷綠葉酒店"]){
    const [item]=await findPlaces(name,new Set(["北海道"]),true,null,()=>assert.fail("unexpected remote search"));
    assert.equal(item.source,"official");
    assert.equal(item.local,true);
    assert.deepEqual(item.pin,[42.8467177,140.6761153]);
    assert.equal(place(item),null);
    assert.match(item.address,/東山温泉/);
  }
  const empty=async()=>({ok:true,json:async()=>({features:[]})});
  for(const query of ["Hilton Niseko Village","Niseko Hilton","二世古希爾頓酒店","ヒルトンニセコビレッジ"]){
    const [item]=await findPlaces(query,new Set(["北海道"]),true,null,()=>assert.fail("unexpected remote search"));
    assert.deepEqual(item.pin,[42.8465144,140.6847529]);
    assert.equal(item.source,"property");
  }
  for(const other of ["Hilton Tokyo","greenleaf tokyo","greenleaf bus stop"])
    assert.deepEqual(await findPlaces(other,new Set(),true,null,empty),[]);
});

test("one lodging field distinguishes local coordinates, place queries and shared URLs",()=>{
  const {classify}=require("../data/stay-location.js");
  for(const q of ["Hoshino Resorts TOMAMU: The Tower","Hotel @ Niseko","Mt.Naeba Prince Hotel","greenleaf niseko","北海道虻田郡ニセコ町東山温泉","048-1592","3-25 Moriokaekimaedori"])
    assert.equal(classify(q).kind,"text");
  for(const q of ["42.8467177,140.6761153","42.8467177 140.6761153","４２.８４６７１７７，１４０.６７６１１５３"])
    assert.deepEqual(classify(q),{kind:"coords",point:[42.8467177,140.6761153]});
  for(const q of ["Hotel name\nhttps://maps.app.goo.gl/abcdef","maps.app.goo.gl/abcd","https://invalid.example","hotel@example.jp","google.co.jp/maps","geo:42,140","https://maps.google.co.jp/?q=42.8,140.6"])
    assert.equal(classify(q).kind,"link");
});

test("Yukotan no Mori resolves the booking name and address locally in Iwate",async()=>{
  for(const q of ["ゆこたんの森","雫石南網張ありね温泉　ゆこたんの森","Yukotan no Mori",
    "〒020-0585 岩手県岩手郡雫石町長山猫沢3-6","岩手県雫石町長山猫沢３－６"]){
    const [item]=await findPlaces(q,new Set(["岩手県"]),true,null,()=>assert.fail("unexpected remote search"));
    assert.deepEqual(item.pin,[39.794563,140.951055]);
    assert.equal(item.local,true);
    assert.equal(place(item),null);
  }
  const [away]=await findPlaces("ゆこたんの森",new Set(["北海道"]),true);
  assert.equal(away.local,false);
});

test("reuse confirmed stays without disclosing the query or trusting a draft",async()=>{
  const rows=[{name:"森の宿",address:"長野県白馬村",confirmed:true,pin:[36.7,137.8],notes:"private"}];
  const offline=()=>assert.fail("unexpected network lookup");
  const [hit]=await findPlaces("森ノ宿",new Set(),true,null,offline,rows);
  assert.equal(hit.source,"saved");
  assert.equal(hit.notes,undefined);
  assert.equal(place(hit),null);
  rows[0].confirmed=false;
  const empty=async()=>({ok:true,json:async()=>({features:[]})});
  assert.deepEqual(await findPlaces("森の宿",new Set(),true,null,empty,rows),[]);
});
test("search retries a bilingual hotel after a weak place match and merges identical pins",async()=>{
  const lookup=async url=>{
    const hotel=new URL(url).searchParams.get("q")==="Pine Lodge";
    return {ok:true,json:async()=>({features:[{geometry:{type:"Point",coordinates:[hotel?141:140,42]},
      properties:{countrycode:"JP",name:hotel?"Pine Lodge":"Pine",osm_key:"tourism",osm_value:hotel?"hotel":"viewpoint"}}]})};
  };
  const found=await findPlaces("パインロッジ (Pine Lodge)",new Set(),true,null,lookup);
  assert.deepEqual(found.map(r=>r.name),["Pine Lodge","Pine"]);
});
test("OCR address, hotel brand and onsen queries have bounded alternatives",async()=>{
  for(const [name,expected] of [["〒123-4567 長 野 県 白 馬 村 1−2","長野県白馬村 1-2"],
    ["Pine Lodge by Hilton","Pine Lodge"],["花巻温泉 旅館若葉","旅館若葉"]]){
    const seen=[];
    await findPlaces(name,new Set(),true,null,async url=>{
      seen.push(new URL(url).searchParams.get("q"));
      return {ok:true,json:async()=>({features:[]})};
    });
    assert.ok(seen.includes(expected),seen.join("|"));
    assert.ok(seen.length<=3);
  }
});

test("walking pins are scoped to confirmed stays and never override property identity", async()=>{
  const {walkingStay,entranceFor,findPlaces}=require("../data/stay-location.js");
  const ki={name:"Ki Niseko",pin:[42.8632418,140.7012474],confirmed:true};
  const candidate=entranceFor(ki.pin);
  assert.equal(candidate.node,11749206200);
  assert.equal(walkingStay(ki).pin,ki.pin);
  assert.equal(entranceFor([42.8633915,140.6997041]),undefined);
  const chosen={...ki,walkPin:candidate.point};
  const [saved]=await findPlaces(ki.name,new Set(),true,null,()=>assert.fail(),[chosen]);
  assert.deepEqual(saved.walkPin,candidate.point);
  assert.deepEqual(walkingStay(chosen).pin,candidate.point);
  assert.equal(place(chosen),ki.pin.join(","));
  for(const walkPin of [[0,0],[42.87,140.71],["42","141"],[],null]){
    assert.equal(walkingStay({...ki,walkPin}).pin,ki.pin);
  }
  assert.equal(walkingStay({...chosen,confirmed:false}).pin,ki.pin);
  const legacy={name:"Skye Niseko",confirmed:true,pin:[42.8631544,140.6982861]};
  assert.deepEqual(walkingStay(legacy).pin,[42.863265,140.6981981]);
  assert.equal(walkingStay(legacy).doorKind,"main");
  assert.equal(place(legacy),"42.8631544,140.6982861");
});

test("short names and one-letter typos offer the intended property for review, not an unrelated first pin",async()=>{
  const areas=new Set(["北海道","岩手県"]);
  const lookup=()=>assert.fail("do not send matching private searches to the geocoder");
  for(const [q,correct] of [
    ["Route Inn Morioka","ホテルルートイン盛岡駅前"],["Hotel Route-Inn Morioka Ekimax","ホテルルートイン盛岡駅前"],
    ["Yukotan","ゆこたんの森"],["Yukotan no Morx","ゆこたんの森"],["Hilton Niseko Villagx","Hilton Niseko Village"],
    ["Sahoro Resort Hotex","Sahoro Resort Hotel"],["The Green Leaf Niseko Villagx","greenleaf"]
  ]){
    const [match]=await findPlaces(q,areas,true,null,lookup);
    assert.equal(match.approximate,true,q);
    assert.deepEqual(match.pin,(await findPlaces(correct,areas,true,null,lookup))[0].pin,q);
  }
  for(const q of ["ANA Holiday Inn Resort Appi Kogex","安比高原假日度假酒店"]){
    const list=await findPlaces(q,areas,true,null,lookup);
    assert.equal(new Set(list.map(r=>String(r.pin))).size,2);
  }
  for(const q of ["Morioka","Yukotax","1-3-25","Hilton Tokyo","Hotel Route-Inn Kushiro"]){
    const none=async()=>({ok:true,json:async()=>({features:[]})});
    assert.deepEqual(await findPlaces(q,areas,true,null,none),[]);
  }
});

test("shared resort addresses do not establish a particular building or entrance",async()=>{
  const search=q=>findPlaces(q,new Set(),true,null,()=>assert.fail("unexpected network lookup"));
  for(const [address,count] of [["北海道上川郡新得町狩勝高原",1],["北海道虻田郡ニセコ町東山温泉",2],
    ["岩手県八幡平市安比高原",3],["岩手県八幡平市安比高原605-227",2]]){
    const results=await search(address);
    assert.equal(new Set(results.map(r=>r.pin.join())).size,count);
    assert.ok(results.every(r=>r.approximate&&r.locality&&!r.walkPin));
  }
  assert.deepEqual((await search("岩手県八幡平市安比高原117-17"))[0].pin,(await search("Hotel Appi Grand"))[0].pin);
  assert.deepEqual((await search("岩手県八幡平市松尾寄木第一地割590-5"))[0].pin,(await search("八幡平 Forest"))[0].pin);
});
