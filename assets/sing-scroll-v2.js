export const MIN_SPEED=17, MAX_SPEED=125;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};

// Viewport geometry must follow the actual visible part of the browser,
// not iOS's large layout viewport when browser chrome is showing.
export function visibleSongBounds(view,chromeBottom=0){
 const rect=view.getBoundingClientRect(),win=view.ownerDocument?.defaultView;
 const vv=win?.visualViewport;
 const top=Math.max(rect.top,Number.isFinite(vv?.offsetTop)?vv.offsetTop:0);
 const bottom=Math.min(rect.bottom,Number.isFinite(vv?.height)?(vv.offsetTop||0)+vv.height:win?.innerHeight||rect.bottom);
 return {top:Math.max(top,chromeBottom),bottom:Math.max(top+1,bottom-8)};
}
export function anchorTarget(view,node,chromeBottom,previousNode=null,pin=null,secondPass=false,endRows=[],bounds=null){
 const v=view.getBoundingClientRect();
 const upper=Math.max(v.top,chromeBottom,bounds?.top??v.top)+6;
 const lower=Math.max(upper+1,Math.min(v.bottom,bounds?.bottom??v.bottom));
 const room=Math.max(40,lower-upper);
 const visibleHeight=Math.max(1,lower-v.top);
 const third=Math.max(v.top+visibleHeight/3,upper+room*.22);
 const half=Math.max(v.top+visibleHeight/2,upper+room*.43,third+24);
 const max=Math.max(0,view.scrollHeight-view.clientHeight);
 const active=node.getBoundingClientRect(),raw=view.scrollTop+active.top;
 // Keep the requested printed context. On a short screen drop the oldest
 // context first so a wrapped active lyric still fits under the toolbar.
 const context=Array.isArray(previousNode)?previousNode:[previousNode];
 let previous=raw;
 for(const candidate of context){
  if(!candidate)continue;
  const top=candidate.getBoundingClientRect().top;
  if((active.bottom??active.top)-top<=lower-upper){
   previous=view.scrollTop+top;break;
  }
 }
 const limit=x=>Math.max(0,Math.min(max,x));
 let reference=raw,ceiling=previous-upper,repeatStart=Infinity;
 if(pin?.start){
  // The whole first pass uses the opening marker as its scroll anchor.
  // Keep its opening visible when possible; a clipped active lyric takes priority.
  const start=pin.start.getBoundingClientRect().top;
  repeatStart=start;
  const end=pin.end?.getBoundingClientRect().bottom??start;
  const reserve=(pin.contextRows??[pin.context]).find(candidate=>candidate&&
   end-candidate.getBoundingClientRect().top<=lower-upper);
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
  const tailStop=limit(view.scrollTop+tailBottom+gap-lower);
  // Don't reposition a visible lyric at the end, even in reduced motion.
  // An intentional seek to a hidden row can still bring that row in view.
  if(tailStop<=current+.5&&active.top>=upper&&(active.bottom??active.top)<=lower&&repeatStart>=upper){
   return {stopAt:current,restAt:current,third:third-upper,half:half-upper};
  }
  ceiling=Math.min(ceiling,Math.max(current,tailStop));
 }
 // Avoid rewinding a repeat while its active printed line is visible.
 // The opening/context is preferred, not a hard cap if a tall repeat or
 // wrapped active line would otherwise disappear below the actual viewport.
 const activeMax=limit(raw-upper);
 const hasBottom=Number.isFinite(active.bottom);
 const activeMin=hasBottom?Math.min(activeMax,limit(view.scrollTop+active.bottom-lower)):0;
 const floor=secondPass&&(!hasBottom||active.top>=upper-.5)?limit(view.scrollTop):0;
 const fit=x=>Math.max(activeMin,Math.min(activeMax,limit(x)));
 const stopAt=hasBottom?Math.max(floor,fit(ceiling)):Math.max(floor,limit(ceiling));
 const restAt=hasBottom?Math.max(floor,fit(Math.min(reference-third,ceiling))):Math.max(floor,limit(Math.min(reference-third,ceiling)));
 // If the newly active line is actually clipped, make only the minimum
 // correction needed to expose it immediately, then continue normal drift.
 const current=limit(view.scrollTop);
 const revealAt=hasBottom?(active.bottom>lower+.5&&current<activeMin?activeMin:active.top<upper-.5&&current>activeMax?activeMax:null):null;
 return {stopAt,restAt,third:third-upper,half:half-upper,...(revealAt!==null?{revealAt}:{})};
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
   if(Number.isFinite(target.revealAt)&&Math.abs(view.scrollTop-target.revealAt)>.5){
    view.scrollTop=target.revealAt;position=view.scrollTop;speed=0;previous=null;
   }
   if(id!==null)return;
   position=view.scrollTop;
   if(Math.abs(target.stopAt-position)<.7)return;
   id=frame(tick);
  },
  stop,
  moving:()=>id!==null
 };
}
