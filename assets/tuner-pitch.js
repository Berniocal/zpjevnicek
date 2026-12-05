export const STRINGS=[
 {number:6,name:'E',midi:40},{number:5,name:'A',midi:45},{number:4,name:'D',midi:50},
 {number:3,name:'G',midi:55},{number:2,name:'H',midi:59},{number:1,name:'E',midi:64}
].map(string=>({...string,hz:440*2**((string.midi-69)/12)}));

export function stringReading(hz,selected=null){
 if(!Number.isFinite(hz)||hz<=0)return null;
 const error=string=>1200*Math.log2(hz/string.hz);
 const string=STRINGS.find(s=>s.number===selected)
  ??STRINGS.reduce((best,next)=>Math.abs(error(next))<Math.abs(error(best))?next:best);
 return {string,hz,cents:error(string)};
}

// YIN's cumulative normalized difference on a short, decimated microphone window.
export function makePitchDetector(sampleRate,frameSize=4096){
 const step=Math.max(1,Math.floor(sampleRate/12000)),rate=sampleRate/step;
 const count=Math.floor(frameSize/step),samples=new Float32Array(count);
 const min=Math.max(2,Math.floor(rate/410)),max=Math.min(Math.ceil(rate/60),Math.floor(count/2)-1);
 const comparable=count-max-1,diff=new Float64Array(max+2);
 return function detect(frame){
  if(frame.length<frameSize||max<=min||comparable<=0)return null;
  let sum=0,square=0;
  for(let i=0;i<count;i++){
   let x=0;
   for(let j=0;j<step;j++)x+=frame[i*step+j];
   samples[i]=x/=step;
   sum+=x;square+=x*x;
  }
  if(square/count-(sum/count)**2<.000005)return null;
  let total=0;diff[0]=1;
  for(let lag=1;lag<=max+1;lag++){
   let d=0;
   for(let i=0;i<comparable;i++){const y=samples[i]-samples[i+lag];d+=y*y;}
   total+=d;diff[lag]=total>0?d*lag/total:1;
  }
  let lag=-1;
  for(let k=min;k<=max;k++){
   if(diff[k]<.17&&diff[k]<=diff[k-1]&&diff[k]<diff[k+1]){lag=k;break;}
  }
  if(lag<0)return null;
  const left=diff[lag-1],centre=diff[lag],right=diff[lag+1],curvature=left-2*centre+right;
  const shift=curvature>0?.5*(left-right)/curvature:0;
  const hz=rate/(lag+Math.max(-.5,Math.min(.5,shift)));
  return hz>=60&&hz<=410?hz:null;
 };
}
