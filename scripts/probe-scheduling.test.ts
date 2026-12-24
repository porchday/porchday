import {afterEach,expect,it,vi} from 'vitest';
import {probeScheduling} from './probe-scheduling';
afterEach(()=>vi.useRealTimers());
it('separates a wall-clock jump from an on-time event loop',async()=>{
 vi.useFakeTimers();let mono=0,wall=0;const timing=probeScheduling({monotonic:()=>mono,wall:()=>wall});
 mono=100;wall=10100;await vi.advanceTimersByTimeAsync(100);
 mono=200;wall=10200;await vi.advanceTimersByTimeAsync(100);
 expect(timing.finish()).toEqual({monotonicDurationMs:200,wallClockDifferenceMs:10000,maxTimerDelayMs:0,timerSamples:2,sampleIntervalMs:100});
 expect(vi.getTimerCount()).toBe(0);
});
it('retains delayed callbacks independently of the wall clock',async()=>{
 vi.useFakeTimers();let mono=0;const timing=probeScheduling({monotonic:()=>mono,wall:()=>mono});
 mono=2100;await vi.advanceTimersByTimeAsync(100);
 mono=2200;await vi.advanceTimersByTimeAsync(100);
 expect(timing.finish()).toMatchObject({monotonicDurationMs:2200,maxTimerDelayMs:2000,wallClockDifferenceMs:0,timerSamples:2});
});
it('captures a stalled final gap before the overdue callback runs and stops once',()=>{
 vi.useFakeTimers();let mono=0;const timing=probeScheduling({monotonic:()=>mono,wall:()=>mono});
 mono=2000;const result=timing.finish();expect(result).toMatchObject({maxTimerDelayMs:1900,timerSamples:0});
 mono=9000;expect(timing.finish()).toBe(result);expect(vi.getTimerCount()).toBe(0);
});
it('does not report sub-interval requests as stalled and preserves backward clock steps',()=>{
 vi.useFakeTimers();let mono=0;const timing=probeScheduling({monotonic:()=>mono,wall:()=>-mono});mono=50;
 expect(timing.finish()).toMatchObject({monotonicDurationMs:50,maxTimerDelayMs:0,wallClockDifferenceMs:-100,timerSamples:0});
});
