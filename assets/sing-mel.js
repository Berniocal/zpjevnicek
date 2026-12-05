/* Standard 16 kHz log-mel filter bank for the Czech FastConformer model. */
const N=512,W=400,H=160,F=80;
const window=Float64Array.from({length:W},(_,i)=>.5-.5*Math.cos(2*Math.PI*i/(W-1)));
const perm=Uint16Array.from({length:N},(_,i)=>parseInt(i.toString(2).padStart(9,'0').split('').reverse().join(''),2));
const cos=Float64Array.from({length:N/2},(_,i)=>Math.cos(2*Math.PI*i/N));
const sin=Float64Array.from({length:N/2},(_,i)=>-Math.sin(2*Math.PI*i/N));
const scale=hz=>hz<1000?hz/(200/3):15+Math.log(hz/1000)/(Math.log(6.4)/27);
const hz=m=>m<15?m*(200/3):1000*Math.exp((m-15)*(Math.log(6.4)/27));
const boundaries=Array.from({length:F+2},(_,i)=>hz(i*scale(8000)/(F+1)));
const mel=boundaries.slice(0,F).map((lo,i)=>{
 const mid=boundaries[i+1],hi=boundaries[i+2],parts=[];
 for(let k=0;k<=N/2;k++){
  const h=k*16000/N;
  if(h>lo&&h<hi)parts.push([k,2/(hi-lo)*Math.min((h-lo)/(mid-lo),(hi-h)/(hi-mid))]);
 }
 return parts;
});
export function logMel(audio){
 const length=Math.floor(audio.length/H)+1,out=new Float32Array(F*length),xr=new Float64Array(N),xi=new Float64Array(N),power=new Float64Array(N/2+1);
 const signal=new Float32Array(audio.length);
 if(audio.length)signal[0]=audio[0];
 for(let i=1;i<audio.length;i++)signal[i]=audio[i]-.97*audio[i-1];
 for(let t=0;t<length;t++){
  xr.fill(0);xi.fill(0);
  for(let k=0;k<W;k++){
   let x=t*H-W/2+k;
   if(x<0)x=-x;
   if(x>=signal.length)x=2*signal.length-x-2;
   xr[perm[k+(N-W)/2]]=(signal[x]??0)*window[k];
  }
  for(let len=2;len<=N;len*=2){
   const half=len/2,stride=N/len;
   for(let p=0;p<N;p+=len)for(let j=0;j<half;j++){
    const a=p+j,b=a+half,c=cos[j*stride],s=sin[j*stride];
    const re=xr[b]*c-xi[b]*s,im=xr[b]*s+xi[b]*c;
    xr[b]=xr[a]-re;xi[b]=xi[a]-im;xr[a]+=re;xi[a]+=im;
   }
  }
  for(let k=0;k<=N/2;k++)power[k]=xr[k]*xr[k]+xi[k]*xi[k];
  for(let m=0;m<F;m++){
   let value=0;for(const [k,q] of mel[m])value+=power[k]*q;
   out[m*length+t]=Math.log(value+2**-24);
  }
 }
 for(let m=0;m<F;m++){
  const j=m*length;let avg=0,st=0;
  for(let i=0;i<length;i++)avg+=out[j+i];
  avg/=length;
  for(let i=0;i<length;i++)st+=(out[j+i]-avg)**2;
  st=Math.sqrt(st/Math.max(1,length-1))+1e-5;
  for(let i=0;i<length;i++)out[j+i]=(out[j+i]-avg)/st;
 }
 return {values:out,length};
}
