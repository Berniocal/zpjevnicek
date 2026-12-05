/* Runs in the audio rendering thread. Samples are never written to storage. */
class ZpjAudio extends AudioWorkletProcessor {
 constructor(){super();this.buf=new Float32Array(4096);this.used=0;}
 process(inputs){
  const frames=inputs[0]?.[0];
  if(frames)for(const x of frames){
   this.buf[this.used++]=x;
   if(this.used===this.buf.length){
    this.port.postMessage(this.buf,[this.buf.buffer]);
    this.buf=new Float32Array(4096);this.used=0;
   }
  }
  return true;
 }
}
registerProcessor('zpj-audio',ZpjAudio);
