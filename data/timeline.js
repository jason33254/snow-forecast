// Exact JST timestamps keep the two maps aligned, including partial first/last days.
const forecastTimeline = (() => {
  function dates(times) {
    return [...new Set(times.map(t=>t.slice(0,10)))];
  }
  function closest(times,date,hour=9) {
    let best=-1, distance=Infinity;
    times.forEach((stamp,i)=>{
      if (!stamp.startsWith(date+"T")) return;
      const gap=Math.abs(Number(stamp.slice(11,13))-hour);
      if (gap<distance) {best=i;distance=gap;}
    });
    return best;
  }
  function interval(times,index) {
    const date=times[index].slice(0,10);
    const first=times.findIndex(t=>t.startsWith(date));
    const next=times.findIndex((t,i)=>i>index && !t.startsWith(date));
    return [first,next<0 ? times.length-1 : next-1];
  }
  function draw({strip,slider,times,index,hourly,pick,values=[],icons=[],format}) {
    const current=times[index];
    if (!current) return;
    const date=current.slice(0,10);
    const days=dates(times);
    const max=Math.max(1,...values.filter(Number.isFinite));
    const clock=Number(current.slice(11,13));
    const active=document.activeElement;
    const focused=strip.contains(active)?active.dataset.date:null;
    strip.replaceChildren(...days.map((day,i)=>{
      const button=document.createElement("button");
      button.type="button";
      button.dataset.date=day;
      button.setAttribute("aria-pressed",String(day===date));
      button.textContent=day.slice(5).replace("-","/");
      if (!hourly) {
        if (icons[i]) button.insertAdjacentHTML("beforeend",icons[i]);
        const amount=values[i];
        const bar=document.createElement("i");
        bar.style.height=(Number.isFinite(amount)?Math.max(0,amount/max)*22:0)+"px";
        const box=document.createElement("span");
        box.append(bar);
        button.append(box,Number.isFinite(amount)?format(amount):"—");
      }
      button.onclick=()=>pick(hourly?closest(times,day,clock):i);
      return button;
    }));
    if(focused)strip.querySelector('[data-date="'+focused+'"]')?.focus({preventScroll:true});
    slider.hidden=!hourly;
    const ticks=slider.nextElementSibling;
    ticks.hidden=!hourly;
    if(!hourly){
      slider.min=0;slider.max=times.length-1;slider.value=index;
      slider.disabled=false;
      slider.setAttribute("aria-valuetext",date+" JST");
      return;
    }
    const [lo,hi]=interval(times,index);
    slider.min=lo;slider.max=hi;slider.value=index;
    slider.disabled=lo===hi;
    slider.setAttribute("aria-valuetext",current.replace("T"," ")+" JST");
    const choices=[...new Set([lo,...[9,12,15].map(h=>closest(times,date,h)),hi])];
    const buttons=choices.map(i=>{
      const b=document.createElement("button");
      b.type="button";b.textContent=times[i].slice(11,16);
      b.setAttribute("aria-pressed",String(i===index));
      b.onclick=()=>pick(i);
      return b;
    });
    const slot=[...ticks.children].indexOf(active);
    ticks.replaceChildren(...buttons);
    if(slot>=0)buttons[slot]?.focus({preventScroll:true});
  }
  return {dates,closest,interval,draw};
})();
if (typeof module !== "undefined") module.exports=forecastTimeline;
