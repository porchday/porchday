/** Offline evidence correlation only. A journey shares a trace across concurrent
 * requests, so join the monitor span -> edge parent -> backend parent exactly.
 * These classify observed failure stages, never provider causes/write outcomes. */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import type {Observation} from './external-monitor-probe.ts';
type Span={id:string;parent?:string;name:string;outcome:string;duration?:number};
type Trace={traceId:string;rootId:string;parentId?:string;service:string;status?:number;revision?:number;droppedSpans?:number;started?:number;responseDuration?:number;spans:Span[]};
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
/** A client deadline has no HTTP status to join on. Match its exact edge
 * parent, then that edge's backend span. A later server response does not turn
 * the client timeout into success or authorize replay of a mutation. */
export function correlateDeadline(traceId:string,spanId:string,records:Trace[]){
 const latest=new Map<string,Trace>();
 for(const r of records.filter(r=>r.traceId===traceId)){
  const key=r.service+':'+r.rootId,old=latest.get(key);
  if(!old||(r.revision??0)>(old.revision??0))latest.set(key,r);
 }
 const edges=[...latest.values()].filter(r=>r.service==='edge'&&r.parentId===spanId);
 if(edges.length!==1)return {match:'missing_or_ambiguous_edge'} as const;
 const edge=edges[0],backends=edge.spans.filter(s=>s.name==='http.backend');
 const apis=backends.length===1?[...latest.values()].filter(r=>r.service==='api'&&r.parentId===backends[0].id&&r.status===edge.status):[];
 const api=apis.length===1?apis[0]:undefined;
 const numeric=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;
 return {match:'matched_edge',serverStatus:numeric(edge.status),edgeStartedAt:numeric(edge.started),edgeResponseMs:numeric(edge.responseDuration),backendSpanMs:backends.length===1?numeric(backends[0].duration):null,
  apiMatch:api?'matched':'missing_or_ambiguous',apiResponseMs:numeric(api?.responseDuration),truncated:!!edge.droppedSpans||!!api?.droppedSpans} as const;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [observations,directory]=process.argv.slice(2);if(!observations||!directory)throw Error('USE_OBSERVATIONS_JSONL_TRACE_DIRECTORY');
 const rows:Observation[]=readFileSync(observations,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s));
 const counts:Record<string,number>={},deadlines:unknown[]=[];
 for(const row of rows)for(const c of row.checks.filter(c=>!c.ok&&c.failure==='deadline')){
  const detail={at:row.at,check:c.name,clientDurationMs:c.durationMs};
  if(!c.traceId||!/^[a-f0-9]{32}$/.test(c.traceId)||!c.spanId){deadlines.push({...detail,match:'missing_trace_context'});continue;}
  let records:Trace[];try{const data=JSON.parse(readFileSync(join(directory,'trace-'+c.traceId+'.json'),'utf8')).data;if(!Array.isArray(data))throw Error('TRACE_FILE_INVALID');records=data;}catch{deadlines.push({...detail,match:'trace_unavailable'});continue;}
  deadlines.push({...detail,...correlateDeadline(c.traceId,c.spanId,records)});
 }
 for(const row of rows)for(const c of row.checks.filter(c=>!c.ok&&c.status!==undefined&&c.status>=500)){
  let classification='trace_unavailable';
  if(c.traceId&&/^[a-f0-9]{32}$/.test(c.traceId)&&c.spanId){
   try{const records=JSON.parse(readFileSync(join(directory,'trace-'+c.traceId+'.json'),'utf8')).data;
    if(Array.isArray(records))classification=correlateFailure(c.traceId,c.spanId,c.status!,records);
   }catch{/* Missing/invalid retained evidence is a coverage limitation. */}
  }
  counts[classification]=(counts[classification]??0)+1;
 }
 console.log(JSON.stringify({counts,deadlines,limitations:['Offline observed stages only; pending writes may commit later.','No mutation replay or provider-root-cause inference.','Server response timing/status does not establish client receipt; cross-host timestamps require clock-offset evidence.','Missing/truncated correlations remain explicit.']},null,2));
}
