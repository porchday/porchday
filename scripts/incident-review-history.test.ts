import {expect,it,vi} from 'vitest';
import {historicalReviewCollector} from './incident-review-history';
import {reviewNotifications} from './incident-review';
import {initialState} from './external-monitor-alerts';
import type {Incident} from './incident-dispatch';
const id='11111111-1111-4111-8111-111111111111';
function fixture(){
 let record:Incident={v:1,id,at:new Date(0).toISOString(),lastAt:new Date(200000).toISOString(),failures:0,failedChecks:['protected_readiness'],phase:'accepted',reviewRequired:true,threadId:'thread',turnId:'exact',closedAt:new Date(200000).toISOString()};
 let now=500000,current='later-unconfirmed-watcher';
 const review={incidentId:id,decision:'notify',summary:'Storage failures need attention.',evidence:['retained evidence']};
 const call=vi.fn(async(method:string)=>method==='thread/turns/list'?{data:[{id:'exact',status:'completed',items:[],itemsView:'notLoaded'}]}:{data:[{turnId:'exact',item:{type:'agentMessage',text:JSON.stringify(review)}}]});
 const close=vi.fn(),save=vi.fn((i:Incident)=>{record=structuredClone(i);}),notify=vi.fn();
 const collector=historicalReviewCollector({candidates:()=>[structuredClone(record)],currentId:()=>current,read:()=>structuredClone(record),save,connect:async()=>({call,close}),notify,now:()=>now});
 return {collector,call,close,save,notify,review,get record(){return record;},setRecord:(i:Incident)=>{record=i;},setCurrent:(v:string)=>{current=v;},advance:()=>{now+=60000;}};
}
it('collects an exact completed disposition after recovery and replacement by a one-probe watcher',async()=>{
 const f=fixture();await f.collector.poll();expect(f.record.review).toEqual(f.review);
 expect(f.call.mock.calls.map(c=>c[0])).toEqual(['thread/turns/list','thread/items/list']);
 const state={...initialState(),pending:[{id,incidentId:id,kind:'outage' as const,at:new Date(0).toISOString(),failedChecks:['protected_readiness'],reviewPending:true}]};
 const next=reviewNotifications(state,()=>f.record,500000);expect(next.pending[0].review?.kind).toBe('reviewed');
 await f.collector.poll();f.advance();await f.collector.poll();expect(f.save).toHaveBeenCalledTimes(1);
});
it('keeps benign historical outcomes quiet and preserves current lifecycle fields',async()=>{
 const f=fixture();f.review.decision='not_incident';await f.collector.poll();
 const state={...initialState(),pending:[{id,incidentId:id,kind:'outage' as const,at:new Date(0).toISOString(),failedChecks:['login'],reviewPending:true}]};
 expect(reviewNotifications(state,()=>f.record,500000).pending).toEqual([]);expect(f.record.closedAt).toBeDefined();
});
it('does not collect another turn or accept invalid JSON, and leaves fallback possible',async()=>{
 const f=fixture();f.call.mockImplementation(async()=>({data:[{id:'other',status:'completed'}]}) as never);await f.collector.poll();expect(f.save).not.toHaveBeenCalled();
 f.advance();f.call.mockImplementation(async(method:string)=>method==='thread/turns/list'?{data:[{id:'exact',status:'completed'}]}:{data:[{turnId:'exact',item:{type:'agentMessage',text:'invalid'}}]});await f.collector.poll();expect(f.save).not.toHaveBeenCalled();
});
it('paginates bounded metadata and refuses a record that becomes current during collection',async()=>{
 const f=fixture();let pages=0;
 f.call.mockImplementation(async(method:string)=>{
  if(method==='thread/turns/list')return ++pages===1?{data:[],nextCursor:'next'}:{data:[{id:'exact',status:'completed'}]};
  f.setCurrent(id);return {data:[{turnId:'exact',item:{type:'agentMessage',text:JSON.stringify(f.review)}}]};
 });await f.collector.poll();expect(pages).toBe(2);expect(f.save).not.toHaveBeenCalled();expect(f.close).toHaveBeenCalled();
});
it('does not inspect the active incident or replay uncertain dispatches',async()=>{
 const f=fixture();f.setCurrent(id);await f.collector.poll();expect(f.call).not.toHaveBeenCalled();
 f.setCurrent('other');f.setRecord({...f.record,phase:'uncertain'});f.advance();await f.collector.poll();expect(f.call).not.toHaveBeenCalled();
});
