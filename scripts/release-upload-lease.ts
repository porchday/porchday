import {DatabaseSync} from 'node:sqlite';
import {constants,closeSync,existsSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,readdirSync,renameSync,writeFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {createHash} from 'node:crypto';
import {deploymentTarget} from './deployment-recovery.ts';

export type AuditedAbsentUpload = {
 operationId:string; evidenceDigest:string; auditEvidenceSha256:string; processEvidenceSha256:string;
 beforeInventorySha256:string; afterInventorySha256:string;
 catalogueComplete:true; candidateAbsent:true; uploaderStopped:true;
 audit:{id:string;worker:string;description:'Upload Version';result:'failure';method:'POST';status:500;time:string};
};
export type UploadPlan={operationId:string;worker:string;source:string;canonicalSha256:string;evidenceDigest:string};
const protocol='porchday-release-upload-sqlite-v1';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const sha=(text:string)=>createHash('sha256').update(text).digest('hex');
export function uploadPlanHash(plan:UploadPlan):string{
 deploymentTarget(plan.worker);
 if(!uuid.test(plan.operationId)||!/^[a-f0-9]{40}$/.test(plan.source)||![plan.canonicalSha256,plan.evidenceDigest].every(value=>/^[a-f0-9]{64}$/.test(value))||Object.keys(plan).sort().join(',')!=='canonicalSha256,evidenceDigest,operationId,source,worker')throw Error('UPLOAD_PLAN_INVALID');
 return sha(JSON.stringify({operationId:plan.operationId,worker:plan.worker,source:plan.source,canonicalSha256:plan.canonicalSha256,evidenceDigest:plan.evidenceDigest}));
}
function directory(path:string){const s=lstatSync(path);if(!s.isDirectory()||s.isSymbolicLink()||s.uid!==process.getuid?.()||(s.mode&0o077)!==0)throw Error('UPLOAD_PERMISSIONS');}
function file(path:string,limit=2*1024*1024){const s=lstatSync(path);if(!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid?.()||(s.mode&0o077)!==0||s.size>limit)throw Error('UPLOAD_PERMISSIONS');}
function text(path:string,limit=2*1024*1024){file(path,limit);return readFileSync(path,'utf8');}
function sync(path:string){const fd=openSync(path,constants.O_RDONLY);try{fsyncSync(fd);}finally{closeSync(fd);}}
function exclusive(path:string,value:unknown,parent:string){const fd=openSync(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{writeFileSync(fd,JSON.stringify(value)+'\n');fsyncSync(fd);}finally{closeSync(fd);}sync(parent);}
type Owner={v:1;protocol:typeof protocol;owner:string;operationId:string;planHash:string;source:string;baselineSha256:string};
type Intent={v:1;planHash:string;operationId:string;at:string};
type Verified={v:1;planHash:string;version:string;evidenceDigest:string};
/** Shared kernel + persistent directory lock, including before a candidate version ID exists. */
export class FileUploadLease{
 private root:string;private db:DatabaseSync;private plan:UploadPlan;private owner:Owner;private held=true;private inFlight=false;
 private constructor(root:string,db:DatabaseSync,plan:UploadPlan,owner:Owner){this.root=root;this.db=db;this.plan=Object.freeze({...plan});this.owner=owner;}
 static acquire(root:string,plan:UploadPlan):FileUploadLease{
  if(!isAbsolute(root))throw Error('UPLOAD_PATH_INVALID');directory(root);const hash=uploadPlanHash(plan),database=join(root,'deployment-recovery.lock.sqlite');
  try{const fd=openSync(database,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);closeSync(fd);sync(root);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  file(database,Number.MAX_SAFE_INTEGER);let db:DatabaseSync;
  try{db=new DatabaseSync(database);try{db.exec('PRAGMA busy_timeout=0; BEGIN IMMEDIATE');}catch(error){db.close();throw error;}}catch{throw Error('UPLOAD_LEASE_BUSY');}
  try{
   if(existsSync(join(root,'release-upload-rejected-absent-'+plan.operationId)))throw Error('UPLOAD_ALREADY_REJECTED');
   if(existsSync(join(root,'release-upload-completed-'+plan.operationId)))throw Error('UPLOAD_ALREADY_COMPLETED');
   if(existsSync(join(root,'release-upload-cancelled-'+plan.operationId)))throw Error('UPLOAD_ALREADY_CANCELLED');
   if(sha(text(join(root,'latest-verified-deployment.json')))!==plan.canonicalSha256)throw Error('UPLOAD_CANONICAL_CHANGED');
   const path=join(root,'deployment-lock'),owner:Owner={v:1,protocol,owner:'release-upload-'+plan.operationId,operationId:plan.operationId,planHash:hash,source:plan.source,baselineSha256:plan.canonicalSha256};
   let created=false;try{mkdirSync(path,{mode:0o700});created=true;sync(root);}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
   directory(path);
   if(created)exclusive(join(path,'owner.json'),owner,path);
   else{let existing:unknown;try{existing=JSON.parse(text(join(path,'owner.json'),4096));}catch{throw Error('UPLOAD_LEASE_HELD');}if(JSON.stringify(existing)!==JSON.stringify(owner))throw Error('UPLOAD_LEASE_HELD');}
   const lease=new FileUploadLease(root,db,plan,owner);lease.assert();lease.intent();lease.verified();return lease;
  }catch(error){db.exec('ROLLBACK');db.close();throw error;}
 }
 assert(signal?:AbortSignal):void{
  signal?.throwIfAborted();if(!this.held)throw Error('UPLOAD_LEASE_NOT_HELD');directory(this.root);directory(join(this.root,'deployment-lock'));
  if(text(join(this.root,'deployment-lock/owner.json'),4096)!==JSON.stringify(this.owner)+'\n')throw Error('UPLOAD_LEASE_CHANGED');
  if(sha(text(join(this.root,'latest-verified-deployment.json')))!==this.plan.canonicalSha256)throw Error('UPLOAD_CANONICAL_CHANGED');
 }
 assertPlan(plan:Readonly<UploadPlan>,signal?:AbortSignal):void{
  this.assert(signal);if(uploadPlanHash(plan)!==this.owner.planHash)throw Error('UPLOAD_PLAN_CHANGED');
 }
 private intent():Intent|null{
  const path=join(this.root,'deployment-lock/upload-intent.json');if(!existsSync(path))return null;
  let value:Intent;try{value=JSON.parse(text(path,4096));}catch{throw Error('UPLOAD_INTENT_INVALID');}
  if(value.v!==1||value.planHash!==this.owner.planHash||value.operationId!==this.plan.operationId||typeof value.at!=='string'||!Number.isFinite(Date.parse(value.at))||Object.keys(value).sort().join(',')!=='at,operationId,planHash,v')throw Error('UPLOAD_INTENT_INVALID');return value;
 }
 private verified():Verified|null{
  const path=join(this.root,'deployment-lock/upload-verified.json');if(!existsSync(path))return null;
  let value:Verified;try{value=JSON.parse(text(path,4096));}catch{throw Error('UPLOAD_VERIFIED_INVALID');}
  if(!this.intent()||value.v!==1||value.planHash!==this.owner.planHash||!uuid.test(value.version)||!/^[a-f0-9]{64}$/.test(value.evidenceDigest)||Object.keys(value).sort().join(',')!=='evidenceDigest,planHash,v,version')throw Error('UPLOAD_VERIFIED_INVALID');return value;
 }
 /** Archive an audited failed inactive upload without calling it successful or replaying it.
  * The read-only verifier must correlate the unique audit entry with the stopped original
  * process, inspect the full version catalogue covering the intent interval, and persist
  * all evidence before returning. HTTP 500 or catalogue absence alone never suffices. */
 async rejectAuditedAbsent(verify:(plan:Readonly<UploadPlan>,signal:AbortSignal)=>Promise<AuditedAbsentUpload>,signal:AbortSignal):Promise<void>{
  this.assert(signal);if(this.inFlight)throw Error('UPLOAD_IN_PROGRESS');const intent=this.intent();if(!intent)throw Error('UPLOAD_INTENT_REQUIRED');if(this.verified())throw Error('UPLOAD_ALREADY_VERIFIED');this.inFlight=true;
  try{
   const proof=await verify(this.plan,signal);this.assert(signal);
   const audit=proof?.audit,hashes=proof&&[proof.evidenceDigest,proof.auditEvidenceSha256,proof.processEvidenceSha256,proof.beforeInventorySha256,proof.afterInventorySha256];
   if(!proof||Object.keys(proof).sort().join(',')!=='afterInventorySha256,audit,auditEvidenceSha256,beforeInventorySha256,candidateAbsent,catalogueComplete,evidenceDigest,operationId,processEvidenceSha256,uploaderStopped'||proof.operationId!==this.plan.operationId||proof.catalogueComplete!==true||proof.candidateAbsent!==true||proof.uploaderStopped!==true||!hashes?.every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))||proof.beforeInventorySha256!==proof.afterInventorySha256||!audit||Object.keys(audit).sort().join(',')!=='description,id,method,result,status,time,worker'||!uuid.test(audit.id)||audit.worker!==this.plan.worker||audit.description!=='Upload Version'||audit.result!=='failure'||audit.method!=='POST'||audit.status!==500||!Number.isFinite(Date.parse(audit.time))||Date.parse(audit.time)<Date.parse(intent.at)||Date.parse(audit.time)>Date.now())throw Error('UPLOAD_AUDITED_FAILURE_INVALID');
   const parent=join(this.root,'deployment-lock'),archive=join(this.root,'release-upload-rejected-absent-'+this.plan.operationId),path=join(parent,'upload-audited-failure.json');
   const record={v:1,planHash:this.owner.planHash,...proof},existing=existsSync(path);
   if(readdirSync(parent).sort().join(',')!==(existing?'owner.json,upload-audited-failure.json,upload-intent.json':'owner.json,upload-intent.json'))throw Error('UPLOAD_DIRECTORY_CHANGED');
   if(existing&&text(path)!==JSON.stringify(record)+'\n')throw Error('UPLOAD_REJECTION_CHANGED');
   if(existsSync(archive))throw Error('UPLOAD_ALREADY_REJECTED');
   if(!existing)exclusive(path,record,parent);this.assert(signal);renameSync(parent,archive);sync(this.root);
  }finally{this.inFlight=false;if(!existsSync(join(this.root,'deployment-lock')))this.close();}
 }
 /** Read historical completion after a crash at archive; never permits a new send. */
 static completed(root:string,plan:UploadPlan):Verified|null{
  if(!isAbsolute(root))throw Error('UPLOAD_PATH_INVALID');directory(root);const hash=uploadPlanHash(plan),path=join(root,'release-upload-completed-'+plan.operationId);
  if(!existsSync(path))return null;directory(path);
  if(readdirSync(path).sort().join(',')!=='owner.json,upload-intent.json,upload-verified.json')throw Error('UPLOAD_DIRECTORY_CHANGED');
  const owner:Owner={v:1,protocol,owner:'release-upload-'+plan.operationId,operationId:plan.operationId,planHash:hash,source:plan.source,baselineSha256:plan.canonicalSha256};
  if(text(join(path,'owner.json'),4096)!==JSON.stringify(owner)+'\n')throw Error('UPLOAD_LEASE_CHANGED');
  const intent=JSON.parse(text(join(path,'upload-intent.json'),4096)),result=JSON.parse(text(join(path,'upload-verified.json'),4096));
  if(intent.v!==1||intent.planHash!==hash||intent.operationId!==plan.operationId||typeof intent.at!=='string'||!Number.isFinite(Date.parse(intent.at))||Object.keys(intent).sort().join(',')!=='at,operationId,planHash,v')throw Error('UPLOAD_INTENT_INVALID');
  if(result.v!==1||result.planHash!==hash||!uuid.test(result.version)||!/^[a-f0-9]{64}$/.test(result.evidenceDigest)||Object.keys(result).sort().join(',')!=='evidenceDigest,planHash,v,version')throw Error('UPLOAD_VERIFIED_INVALID');return result;
 }
 /** Existing intent always means reconcile, even if no request reached the provider. */
 async dispatchOnce(authorize:(plan:Readonly<UploadPlan>,signal:AbortSignal)=>Promise<void>,send:(operationId:string,signal:AbortSignal)=>Promise<void>,signal:AbortSignal):Promise<'dispatched'|'reconcile'> {
  this.assert(signal);if(this.inFlight)throw Error('UPLOAD_IN_PROGRESS');if(this.intent())return 'reconcile';this.inFlight=true;
  try{
   await authorize(this.plan,signal);this.assert(signal);
   const parent=join(this.root,'deployment-lock');exclusive(join(parent,'upload-intent.json'),{v:1,planHash:this.owner.planHash,operationId:this.plan.operationId,at:new Date().toISOString()},parent);
   this.assert(signal);
   try{await send(this.plan.operationId,signal);this.assert(signal);return 'dispatched';}catch{return 'reconcile';}
  }finally{this.inFlight=false;}
 }
 /** Read-only reconciliation must verify exact upload bytes/resources and unchanged active routing.
  * Persist its private evidence first and return that evidence's SHA-256. Success is not activation. */
 async reconcile(verify:(plan:Readonly<UploadPlan>,signal:AbortSignal)=>Promise<{version:string;evidenceDigest:string}>,signal:AbortSignal):Promise<void>{
  this.assert(signal);if(this.inFlight)throw Error('UPLOAD_IN_PROGRESS');if(!this.intent())throw Error('UPLOAD_INTENT_REQUIRED');this.inFlight=true;
  try{
   const result=await verify(this.plan,signal);this.assert(signal);
   if(!uuid.test(result.version)||!/^[a-f0-9]{64}$/.test(result.evidenceDigest))throw Error('UPLOAD_VERIFICATION_INVALID');
   const record:Verified={v:1,planHash:this.owner.planHash,version:result.version,evidenceDigest:result.evidenceDigest},existing=this.verified();
   if(existing){if(JSON.stringify(existing)!==JSON.stringify(record))throw Error('UPLOAD_VERIFICATION_CHANGED');}
   else exclusive(join(this.root,'deployment-lock/upload-verified.json'),record,join(this.root,'deployment-lock'));
  }finally{this.inFlight=false;}
 }
 /** Cancel only an owned preparation with no durable dispatch intent; preserve its owner record. */
 cancelBeforeDispatch():void{
  this.assert();if(this.inFlight)throw Error('UPLOAD_IN_PROGRESS');
  const parent=join(this.root,'deployment-lock'),archive=join(this.root,'release-upload-cancelled-'+this.plan.operationId);
  if(this.intent()||this.verified())throw Error('UPLOAD_CANCELLATION_UNSAFE');
  if(readdirSync(parent).sort().join(',')!=='owner.json')throw Error('UPLOAD_DIRECTORY_CHANGED');
  if(existsSync(archive))throw Error('UPLOAD_ALREADY_CANCELLED');
  renameSync(parent,archive);sync(this.root);this.close();
 }
 /** Archive only reconciled inactive uploads. Does not change canonical active state. */
 release():Verified{
  this.assert();if(this.inFlight)throw Error('UPLOAD_IN_PROGRESS');const record=this.verified();if(!record)throw Error('UPLOAD_RECONCILIATION_REQUIRED');
  const parent=join(this.root,'deployment-lock'),archive=join(this.root,'release-upload-completed-'+this.plan.operationId);
  if(readdirSync(parent).sort().join(',')!=='owner.json,upload-intent.json,upload-verified.json')throw Error('UPLOAD_DIRECTORY_CHANGED');
  if(existsSync(archive))throw Error('UPLOAD_ALREADY_COMPLETED');renameSync(parent,archive);sync(this.root);this.close();return record;
 }
 /** Unknown operations retain their marker. Closing never permits dispatch from a resumed intent. */
 close():void{if(this.inFlight)throw Error('UPLOAD_IN_PROGRESS');if(this.held){this.held=false;try{this.db.exec('ROLLBACK');}finally{this.db.close();}}}
}
