/** Offline evidence correlation only. A journey shares a trace across concurrent
 * requests, so join the monitor span -> edge parent -> backend parent exactly.
 * These classify observed failure stages, never provider causes/write outcomes. */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import type {Observation} from './external-monitor-probe.ts';
type Span={id:string;parent?:string;name:string;outcome:string;duration?:number};
type Trace={traceId:string;rootId:string;parentId?:string;service:string;status?:number;revision?:number;droppedSpans?:number;spans:Span[]};
export function correlateFailure(traceId:string,spanId:string,status:number,records:Trace[]){
 const latest=new Map<string,Trace>();
 for(const r of records.filter(r=>r.traceId===traceId)){
  const key=r.service+':'+r.rootId,old=latest.get(key);
  if(!old||(r.revision??0)>(old.revision??0))latest.set(key,r);
 }
 const edges=[...latest.values()].filter(r=>r.service==='edge'&&r.parentId===spanId&&r.status===status);
 if(edges.length!==1)return 'missing_or_ambiguous_edge';
 const parents=new Set(edges[0].spans.filter(s=>s.name==='http.backend').map(s=>s.id));
 const apis=[...latest.values()].filter(r=>r.service==='api'&&parents.has(r.parentId??'')&&r.status===status);
 if(apis.length!==1)return 'missing_or_ambiguous_api';
 const api=apis[0];
 if(edges[0].droppedSpans||api.droppedSpans)return 'truncated';
 const under=(phase:Span)=>api.spans.filter(s=>{
  let p=s.parent;const seen=new Set<string>();
  while(p&&!seen.has(p)){if(p===phase.id)return true;seen.add(p);p=api.spans.find(x=>x.id===p)?.parent;}
  return false;
 });
 const denial=api.spans.find(s=>s.name==='phase.denial_publish'&&s.outcome==='error');
 if(denial){
  const put=under(denial).find(s=>s.name==='r2.put');
  if(put?.outcome==='pending')return 'denial_write_pending_at_capture';
  if(put?.outcome==='error')return 'denial_write_error';
 }
 const guard=api.spans.find(s=>s.name==='phase.read_guard'&&s.outcome==='error');
 if(guard){
  const children=under(guard);
  if(children.some(s=>s.name==='r2.get'&&s.outcome==='pending')&&children.some(s=>s.name==='phase.journal_db'&&s.outcome==='ok'))return 'journal_read_pending_database_completed';
 }
 return 'unclassified';
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [observations,directory]=process.argv.slice(2);if(!observations||!directory)throw Error('USE_OBSERVATIONS_JSONL_TRACE_DIRECTORY');
 const rows:Observation[]=readFileSync(observations,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s));
 const counts:Record<string,number>={};
 for(const row of rows)for(const c of row.checks.filter(c=>!c.ok&&c.status!==undefined&&c.status>=500)){
  let classification='trace_unavailable';
  if(c.traceId&&/^[a-f0-9]{32}$/.test(c.traceId)&&c.spanId){
   try{const records=JSON.parse(readFileSync(join(directory,'trace-'+c.traceId+'.json'),'utf8')).data;
    if(Array.isArray(records))classification=correlateFailure(c.traceId,c.spanId,c.status!,records);
   }catch{/* Missing/invalid retained evidence is a coverage limitation. */}
  }
  counts[classification]=(counts[classification]??0)+1;
 }
 console.log(JSON.stringify({counts,limitations:['Offline observed stages only; pending writes may commit later.','No mutation replay or provider-root-cause inference.','Missing/truncated correlations remain explicit.']},null,2));
}
