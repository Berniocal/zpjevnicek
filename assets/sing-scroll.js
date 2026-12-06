export const MIN_SPEED=17, MAX_SPEED=125;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

export function anchorTarget(view,node,chromeBottom,previousNode=null,pin=null,secondPass=false,endRows=[]){
 const v=view.getBoundingClientRect();
 const upper=Math.max(v.top,chromeBottom)+6;
 const room=Math.max(40,v.bottom-upper);
 const third=Math.max(v.top+v.height/3,upper+room*.22);
 const half=Math.max(v.top+v.height/2,upper+room*.43,third+24);
 const max=Math.max(0,view.scrollHeight-view.clientHeight);
 const active=node.getBoundingClientRect(),raw=view.scrollTop+active.top;
 // Keep the requested printed context. On a short screen drop the oldest
 // context first so a wrapped active lyric still fits under the toolbar.
 const context=Array.isArray(previousNode)?previousNode:[previousNode];
 let previous=raw;
 for(const candidate of context){
  if(!candidate)continue;
  const top=candidate.getBoundingClientRect().top;
  if((active.bottom??active.top)-top<=v.bottom-upper){
   previous=view.scrollTop+top;break;
  }
 }
 const limit=x=>Math.max(0,Math.min(max,x));
 let reference=raw,ceiling=previous-upper,repeatStart=Infinity;
 if(pin?.start){
  // The whole first pass uses the opening marker as its scroll anchor.
  // Never chase the active lyric away from the top of the repeat.
  const start=pin.start.getBoundingClientRect().top;
  repeatStart=start;
  const end=pin.end?.getBoundingClientRect().bottom??start;
  const reserve=(pin.contextRows??[pin.context]).find(candidate=>candidate&&
   end-candidate.getBoundingClientRect().top<=v.bottom-upper);
  reference=view.scrollTop+start;
  ceiling=view.scrollTop+(reserve?.getBoundingClientRect().top??start)-upper;
 }
 // Use rendered rows, not scrollHeight: singing mode adds a large bottom
 // padding and the last DOM row is not necessarily the lowest in columns.
 let tailRow=null,tailBottom=-Infinity;
 for(const row of endRows){
  const box=row.getBoundingClientRect();
  if(box.bottom>box.top&&box.bottom>tailBottom){tailRow=row;tailBottom=box.bottom;}
 }
 if(tailRow){
  const lineHeight=parseFloat(tailRow.ownerDocument?.defaultView?.getComputedStyle(tailRow).lineHeight);
  const gap=3*(Number.isFinite(lineHeight)&&lineHeight>0?lineHeight:24);
  const current=limit(view.scrollTop);
  const tailStop=limit(view.scrollTop+tailBottom+gap-v.bottom);
  // Don't reposition a visible lyric at the end, even in reduced motion.
  // An intentional seek to a hidden row can still bring that row in view.
  if(tailStop<=current+.5&&active.top>=upper&&(active.bottom??active.top)<=v.bottom&&repeatStart>=upper){
   return {stopAt:current,restAt:current,third:third-upper,half:half-upper};
  }
  ceiling=Math.min(ceiling,Math.max(current,tailStop));
 }
 // If the user or a geometry change left the view farther down, do not
 // make the transition to the repeated print row scroll back on its own.
 const floor=secondPass?limit(view.scrollTop):0;
 return {stopAt:Math.max(floor,limit(ceiling)),restAt:Math.max(floor,limit(Math.min(reference-third,ceiling))),third:third-upper,half:half-upper};
}

// One motion with a smoothed, rate-limited velocity. New rows don't restart easing.
export function lyricScroller(view,{frame=requestAnimationFrame,cancelFrame=cancelAnimationFrame,reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches}={}){
 let id=null,target=null,position=0,speed=0,previous=null;
 function stop(){
  if(id!==null)cancelFrame(id);
  id=null;previous=null;speed=0;
 }
 function tick(now){
  const dt=previous===null?1/60:Math.min(.045,(now-previous)/1000);
  previous=now;
  const delta=target.stopAt-position;
  if(Math.abs(delta)<.7){view.scrollTop=target.stopAt;stop();return;}
  const space=Math.abs(delta);
  const preferred=delta<0
   ?-Math.min(85,MIN_SPEED+space*.33)
   :MIN_SPEED+35*ease(space/target.third)+
     34*ease((space-target.third)/(target.half-target.third))+
     (MAX_SPEED-MIN_SPEED-69)*ease((space-target.half)/160);
  const average=speed+(preferred-speed)*(1-Math.exp(-dt/.48));
  const dv=Math.max(-65*dt,Math.min(65*dt,average-speed));
  speed+=dv;
  // A correction may reverse course; don't let the previously accumulated
  // velocity carry an earlier confirmed lyric farther off-screen.
  const advance=speed*Math.sign(delta)>0?Math.min(space,Math.abs(speed*dt)):0;
  position+=Math.sign(delta)*advance;
  view.scrollTop=position;
  id=frame(tick);
 }
 return {
  to(geometry){
   target=geometry;
   if(reduced()){stop();view.scrollTop=target.restAt;return;}
   if(id!==null)return;
   position=view.scrollTop;
   if(Math.abs(target.stopAt-position)<.7)return;
   id=frame(tick);
  },
  stop,
  moving:()=>id!==null
 };
}
