import {expect,it} from 'vitest';
import {correlateFailure,correlateDeadline} from './review-failed-traces';
const edge={traceId:'trace',rootId:'edge',parentId:'monitor',service:'edge',status:503,spans:[{id:'backend',name:'http.backend',outcome:'ok'}]};
const api={traceId:'trace',rootId:'api',parentId:'backend',service:'api',status:503,spans:[{id:'publish',name:'phase.denial_publish',outcome:'error'},{id:'put',parent:'publish',name:'r2.put',outcome:'pending'}]};
it('joins concurrent journey requests by exact parents, not trace ID alone',()=>{
 const unrelated={...api,rootId:'other',parentId:'other-backend',spans:api.spans.map(s=>s.id==='put'?{...s,outcome:'error'}:s)};
 expect(correlateFailure('trace','monitor',503,[unrelated,edge,api])).toBe('denial_write_pending_at_capture');
 expect(correlateFailure('trace','missing',503,[edge,api])).toBe('missing_or_ambiguous_edge');
});
it('uses latest revision and never equates pending with failed or absent writes',()=>{
 const latest={...api,revision:2,spans:api.spans.map(s=>s.id==='put'?{...s,outcome:'error'}:s)};
 expect(correlateFailure('trace','monitor',503,[latest,edge,{...api,revision:1}])).toBe('denial_write_error');
});
it('retains truncation and ambiguous/missing backend evidence',()=>{
 expect(correlateFailure('trace','monitor',503,[edge,{...api,droppedSpans:1}])).toBe('truncated');
 expect(correlateFailure('trace','monitor',503,[edge])).toBe('missing_or_ambiguous_api');
 expect(correlateFailure('trace','monitor',503,[edge,api,{...api,rootId:'second'}])).toBe('missing_or_ambiguous_api');
});
it('requires related completed database evidence before distinguishing the stalled journal read',()=>{
 const spans=[{id:'guard',name:'phase.read_guard',outcome:'error'},{id:'get',parent:'guard',name:'r2.get',outcome:'pending'},{id:'db',parent:'guard',name:'phase.journal_db',outcome:'ok'}];
 expect(correlateFailure('trace','monitor',503,[edge,{...api,spans}])).toBe('journal_read_pending_database_completed');
 expect(correlateFailure('trace','monitor',503,[edge,{...api,spans:spans.map(s=>s.id==='db'?{...s,parent:'unrelated'}:s)}])).toBe('unclassified');
});

it('retains a slow exact backend span even when the API trace is absent',()=>{
 const timed={...edge,status:200,started:1000,responseDuration:65899,spans:[{id:'backend',name:'http.backend',outcome:'ok',duration:65899}]};
 const unrelated={...api,status:200,parentId:'other-request',responseDuration:80};
 expect(correlateDeadline('trace','monitor',[timed,unrelated])).toMatchObject({match:'matched_edge',serverStatus:200,edgeResponseMs:65899,backendSpanMs:65899,apiMatch:'missing_or_ambiguous',apiResponseMs:null});
});
it('does not substitute another fast request in the same journey for a timed-out request',()=>{
 const timed={...edge,status:401,started:22000,responseDuration:127};
 const exact={...api,status:401,responseDuration:81};
 const other={...api,rootId:'other',parentId:'unrelated',status:200,responseDuration:20};
 expect(correlateDeadline('trace','monitor',[other,timed,exact])).toMatchObject({serverStatus:401,edgeStartedAt:22000,edgeResponseMs:127,apiMatch:'matched',apiResponseMs:81});
 expect(correlateDeadline('trace','unknown',[timed,exact])).toEqual({match:'missing_or_ambiguous_edge'});
});
it('preserves latest revisions, ambiguity, truncation and missing timing',()=>{
 const old={...edge,revision:1,responseDuration:500},latest={...edge,revision:2,responseDuration:700};
 expect(correlateDeadline('trace','monitor',[latest,old,{...api,droppedSpans:1}])).toMatchObject({edgeResponseMs:700,apiResponseMs:null,truncated:true});
 expect(correlateDeadline('trace','monitor',[edge,{...edge,rootId:'another'}])).toEqual({match:'missing_or_ambiguous_edge'});
 expect(correlateDeadline('trace','monitor',[edge,api,{...api,rootId:'duplicate'}])).toMatchObject({apiMatch:'missing_or_ambiguous'});
 expect(correlateDeadline('trace','monitor',[{...edge,responseDuration:NaN}])).toMatchObject({edgeResponseMs:null,edgeStartedAt:null});
});
