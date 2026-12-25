const {test}=require("node:test");
const assert=require("node:assert/strict");
const {candidates}=require("../data/place-scan.js");

test("join a wrapped calendar title and remove duplicate spellings",()=>{
  const rows=candidates("Stay at 森の温泉　あお\nぞらの宿\n森の温泉 _ あお ぞらの宿\n日本\nCheck-in\nMonday, 1 Jan 2024");
  assert.deepEqual(rows,["森の温泉あおぞらの宿","あおぞらの宿"]);
});

test("offer a non-hotel landmark, private home or Japanese address",()=>{
  assert.deepEqual(candidates("Place: Oak Ridge House\nMorioka Station\n岩手 県 八幡 平 市 松尾 寄木"),[
    "Oak Ridge House","Morioka Station","岩手県八幡平市松尾寄木"
  ]);
  assert.deepEqual(candidates("綠野公寓"),["綠野公寓"]);
  assert.deepEqual(candidates("位置不明\n住所：長野県北安曇郡白馬村"),["長野県北安曇郡白馬村"]);
  assert.deepEqual(candidates("Nature Point"),["Nature Point"]);
});

test("ignore non-place booking fields and avoid suggesting contact details",()=>{
  for(const line of ["訂 單 編 號: TEST12345","電話 +81 123 456 789","Hotel booking number: AB123456",
    "contact@example.org","確認碼: ABC123","住客姓名: A Person","Check-out 10:00","酒店住宿體驗保障",
    "Standard Single room", "Hotel info https://example.org","日本",""]){
    assert.deepEqual(candidates(line),[]);
  }
});

test("prefer place labels and limit suggestions on a long screenshot",()=>{
  const rows=candidates("Hotel Pine\nLake Hotel\nMaple Inn\nPine Villa\nOak Lodge\nRiver House\nStay at Sun Terrace");
  assert.equal(rows.length,5);
  assert.equal(rows[0],"Sun Terrace");
});

test("keep room and booking in lodging names but reject private fields",()=>{
  for(const name of ["Powder Room Lodge","Niseko Bed & Breakfast","Booking Lodge"])
    assert.deepEqual(candidates(name+"\nBooking number: 12345\nRoom 204"),[name]);
});

test("both the full OCR line and short onsen name resolve without sending booking text",async()=>{
  const {findPlaces}=require("../data/stay-location.js");
  const rows=candidates("予約詳細\n堆石南網張ありね温泉　ゆこたんの森\nチェックイン\n2027年1月17日(日) - 2027年1月20日(水)");
  assert.deepEqual(rows,["堆石南網張ありね温泉ゆこたんの森","ゆこたんの森"]);
  for(const row of rows){
    const [item]=await findPlaces(row,new Set(["岩手県"]),true,null,()=>assert.fail("unexpected request"));
    assert.equal(item.name,"雫石南網張ありね温泉 ゆこたんの森");
  }
});

const {booking}=require("../data/place-scan.js");
const range={start:"2027-01-17",end:"2027-01-20"};
const timed={...range,checkInTime:"16:30",checkOutTime:"10:00"};
test("read two-column Japanese booking OCR with sparse lines and a phone clock",()=>{
  assert.deepEqual(booking("3:33\n予約 詳細\nチェ ッ ク イ ン\nチェ ッ ク ア ウト\n２０２７ 年 1 月 17 日 (日 )\n2027 年 1 月 20 日 ( 水 )\n16：30\n10:00\nキャンセル 2027年1月15日"),timed);
});
test("pair labelled dates and times across languages",()=>{
  assert.deepEqual(booking("Check-in 2027-01-17 4:30 PM\nCheck-out 2027-01-20 10:00 AM"),timed);
  assert.deepEqual(booking("入住2027年1月17日 16:30\n退房2027年1月20日 10:00"),timed);
  assert.deepEqual(booking("入住 退房\n2027/1/17 2027/1/20\n16:30"),range);
});
test("reject ambiguous dates, unrelated times, invalid dates and reversed stays",()=>{
  for(const text of ["2027/1/17 2027/1/20","入住 退房 2027/2/30 2027/3/1","入住 退房 2027/1/20 2027/1/17","入住 退房 2027/1/17 2027/1/20 2027/1/22"])
    assert.equal(booking(text),null);
  for(const time of ["25:00 10:00","16:30 10:00 12:00","16:30 - 19:00","取消 16:30 10:00"])
    assert.deepEqual(booking("入住 退房 2027/1/17 2027/1/20 "+time),range);
});

test("calendar location and wrapped title match the same branch locally",async()=>{
  const {findPlaces}=require("../data/stay-location.js");
  const input="🏨 盛岡站前 Route-Inn (16–\n17/1)\nホテルルートイン盛岡駅前・岩手県盛岡市\n盛岡駅前通３番２５号\n2027/01/16\n1日前の9:00に通知\n1晚；1/16 入住 (15:00–00:00)，1/17 退房。";
  assert.deepEqual(booking(input),{start:"2027-01-16",end:"2027-01-17",checkInTime:"15:00"});
  const rows=candidates(input);
  assert.equal(rows[0],"ホテルルートイン盛岡駅前");
  assert.ok(rows.includes("盛岡站前 Route-Inn"));
  assert.ok(rows.includes("岩手県盛岡市盛岡駅前通3番25号"));
  for(const q of [...rows,"Hotel Route Inn Morioka Ekimae"]){
    const [place]=await findPlaces(q,new Set(["岩手県"]),true,null,()=>assert.fail("network"));
    assert.deepEqual(place.pin,[39.70069,141.1385]);
  }
});
test("calendar ignores ambiguous dates, reminder times and contact details",()=>{
  for(const input of ["1/16 入住 1/17 退房","2027/1/18\n1/16 入住 1/17 退房","2027/2/28\n2/28 入住 2/30 退房","2027/1/16\n2027/1/17\n1/16 入住 1/17 退房"])
    assert.equal(booking(input),null);
  assert.deepEqual(booking("2026/12/31\n12/31 入住 1/1 退房"),{start:"2026-12-31",end:"2027-01-01"});
  assert.deepEqual(candidates("15:00 Hotel Metropolitan Morioka\n入住 盛岡大都會酒店\nゆこたんの森\nHotel Pine・岩手県盛岡市 guest@example.org"),["Hotel Metropolitan Morioka","盛岡大都會酒店","ゆこたんの森"]);
});

test("English calendar spans and dates before multilingual check-in labels",()=>{
  for(const date of ["January 17, 2027 – January 20, 2027","Jan 17–20, 2027"])
    assert.deepEqual(booking("Google Calendar\nHotel Route-Inn Morioka Ekimae\n"+date+"\n9:00 notification"),range);
  for(const labels of [["入住","退房"],["Check in","Check out"],["チェックイン","チェックアウト"]])
    assert.deepEqual(booking("2027/01/17\n"+labels[0]+" 16:30\n2027/01/20\n"+labels[1]+" 10:00"),timed);
  for(const text of ["Meeting\nJan 17–20, 2027","Hotel A\nFeb 30–31, 2027","Hotel A\nJan 17–20, 2027\nHotel B\nJan 21–23, 2027"])
    assert.equal(booking(text),null);
});
