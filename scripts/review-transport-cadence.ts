/** Offline recurrence diagnostic. No packet capture, network requests, alert
 * changes or inference that periodicity proves a particular root cause. */
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import type {Observation} from './external-monitor-probe.ts';
export function transportCadence(rows:Observation[],start:string,end:string){
 const from=Date.parse(start),to=Date.parse(end);if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)throw Error('INVALID_INTERVAL');
 const sorted=rows.filter(r=>Date.parse(r.at)>from&&Date.parse(r.at)<=to).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 if(sorted.some((r,i)=>i>0&&r.at===sorted[i-1].at))throw Error('DUPLICATE_OBSERVATION');
 const episodes:{start:number;last:number;failedJourneys:number;statusAlsoFailed:boolean;segment:number}[]=[];
 let previous=from,segment=0,gaps=0;
 for(const r of sorted){
  const at=Date.parse(r.at);if(at-previous>45000){segment++;gaps++;}previous=at;
  if(!r.checks.some(c=>!c.ok&&c.failure!=='dependency'&&c.connection?.phase==='tls'))continue;
  const statusAlsoFailed=r.checks.some(c=>c.name==='monitor_freshness'&&!c.ok&&c.failure!=='dependency');
  const last=episodes.at(-1);
  if(last&&last.segment===segment&&at-last.last<=60000){last.last=at;last.failedJourneys++;last.statusAlsoFailed||=statusAlsoFailed;}
  else episodes.push({start:at,last:at,failedJourneys:1,statusAlsoFailed,segment});
 }
 if(to-previous>45000)gaps++;
 const intervals=episodes.slice(1).flatMap((e,i)=>e.segment===episodes[i].segment?[(e.start-episodes[i].start)/60000]:[]).sort((a,b)=>a-b);
 const mid=Math.floor(intervals.length/2),median=intervals.length?(intervals.length%2?intervals[mid]:(intervals[mid-1]+intervals[mid])/2):null;
 return {start,end,episodes:episodes.length,failedJourneys:episodes.reduce((sum,e)=>sum+e.failedJourneys,0),episodesWithStatusFailure:episodes.filter(e=>e.statusAlsoFailed).length,coverageGaps:gaps,comparableIntervals:intervals.length,medianIntervalMinutes:median,intervalsWithinTwoMinutesOfMedian:median===null?0:intervals.filter(n=>Math.abs(n-median)<=2).length,
  limitations:['Episodes merge TLS failures no more than 60 seconds apart; healthy intervening samples remain in original history.','Intervals across observation gaps greater than 45 seconds are excluded.','Recurrence is an investigative lead, not proof of Mac, network or provider cause.']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [file,start,end]=process.argv.slice(2);if(!file||!start||!end)throw Error('USE_JSONL_START_END');
 console.log(JSON.stringify(transportCadence(readFileSync(file,'utf8').split('\n').filter(Boolean).map(s=>JSON.parse(s)),start,end),null,2));
}
