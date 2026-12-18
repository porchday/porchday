import {readdirSync} from 'node:fs';
import {join} from 'node:path';
import {IncidentCodex} from './incident-codex.ts';
import {completedReview,type Incident} from './incident-dispatch.ts';
import {atomicJson,privateFile} from './external-monitor-store.ts';

type Rpc={call(method:string,params:any):Promise<any>;close():void};
type Dependencies={candidates:()=>Incident[];currentId:()=>string|undefined;read:(id:string)=>Incident;save:(item:Incident)=>void;connect:()=>Promise<Rpc>;notify:(event:string,id:string)=>void;now?:()=>number};
/** Completed recovery can be followed by a one-probe watcher that never starts
 * another turn. Collect historical receipts independently of that current
 * watcher. Only read acknowledged exact turns; never start/resume/replay work. */
export function historicalReviewCollector(deps:Dependencies){
 let busy=false,lastAttempt=-Infinity,offset=0;
 return {async poll(){
  const now=deps.now?.()??Date.now();if(busy||now-lastAttempt<60000)return;
  busy=true;lastAttempt=now;let rpc:Rpc|undefined;
  try{
   const eligible=(i:Incident)=>i.reviewRequired&&!i.review&&i.phase==='accepted'&&!!i.threadId&&!!i.turnId&&i.id!==deps.currentId();
   const candidates=deps.candidates().filter(eligible);if(!candidates.length)return;
   // Bounded work with rotation so an invalid old receipt cannot starve others.
   const batch=Array.from({length:Math.min(8,candidates.length)},(_,n)=>candidates[(offset+n)%candidates.length]);offset=(offset+batch.length)%candidates.length;
   rpc=await deps.connect();
   for(const item of batch){
    try{
     let cursor:string|undefined,turn:any;
     for(let page=0;page<4;page++){
      const result=await rpc.call('thread/turns/list',{threadId:item.threadId,limit:30,sortDirection:'desc',itemsView:'notLoaded',...(cursor?{cursor}:{})});
      turn=result.data?.find((t:any)=>t.id===item.turnId);
      if(turn||!result.nextCursor)break;cursor=result.nextCursor;
     }
     if(turn?.status!=='completed')continue;
     const review=await completedReview(item,turn,rpc);
     // Preserve newer lifecycle fields and never race the current dispatcher.
     const fresh=deps.read(item.id);
     if(!eligible(fresh)||fresh.turnId!==item.turnId||fresh.threadId!==item.threadId)continue;
     fresh.review=review;delete fresh.error;deps.save(fresh);
     deps.notify('incident_historical_review_completed',item.id);
    }catch{deps.notify('incident_historical_review_invalid',item.id);}
   }
  }finally{rpc?.close();busy=false;}
 }};
}
export function createHistoricalReviewCollector(directory:string,codexPath:string,notify:Dependencies['notify']){
 const read=(id:string)=>JSON.parse(privateFile(join(directory,id+'.json'))) as Incident;
 return historicalReviewCollector({
  candidates:()=>readdirSync(directory).filter(n=>/^[a-f0-9-]{36}\.json$/.test(n)).sort().map(n=>read(n.slice(0,-5))),
  currentId:()=>JSON.parse(privateFile(join(directory,'current.json'))).id,
  read,save:item=>atomicJson(join(directory,item.id+'.json'),item),
  connect:()=>IncidentCodex.connect(codexPath),notify,
 });
}
