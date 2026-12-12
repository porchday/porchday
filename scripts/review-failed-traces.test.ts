import {expect,it} from 'vitest';
import {correlateFailure} from './review-failed-traces';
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
