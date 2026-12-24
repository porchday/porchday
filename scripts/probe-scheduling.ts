/** Numeric, request-local diagnostics only. No network or alert-policy effects. */
export type ProbeScheduling={monotonicDurationMs:number;wallClockDifferenceMs:number;maxTimerDelayMs:number;timerSamples:number;sampleIntervalMs:100};
export function probeScheduling(options:{monotonic?:()=>number;wall?:()=>number}={}){
 const monotonic=options.monotonic??(()=>performance.now()),wall=options.wall??Date.now;
 const start=monotonic(),wallStart=wall();let previous=start,maxDelay=0,samples=0,result:ProbeScheduling|undefined;
 const observe=()=>{const now=monotonic();maxDelay=Math.max(maxDelay,now-previous-100);previous=now;};
 const timer=setInterval(()=>{observe();samples++;},100);timer.unref();
 return {finish():ProbeScheduling{
  if(result)return result;
  clearInterval(timer);
  // A completed request may resume before an overdue timer callback. Include
  // that final gap, but do not count it as an executed timer sample.
  const end=monotonic();maxDelay=Math.max(maxDelay,end-previous-100);
  const elapsed=end-start;
  result={monotonicDurationMs:Math.max(0,Math.round(elapsed)),wallClockDifferenceMs:Math.round(wall()-wallStart-elapsed),maxTimerDelayMs:Math.max(0,Math.round(maxDelay)),timerSamples:samples,sampleIntervalMs:100};
  return result;
 }};
}
