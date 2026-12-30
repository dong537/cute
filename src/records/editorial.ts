import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import {stories} from './learn-data';
import { knowledgeArticlePath, knowledgeArticles } from './knowledge';

export type Story = typeof stories[number] & { href?: string };
export type ClinicEdit = {
  info?: {name:string;address:string;province:string;city:string;district:string;hours:string[]};
  doctors?: Record<string,{name:string;years:number;days:number[];slot:string}>;
  fees?: Record<string,{low:number;high:number} | null>;
};
export type Changes = {
  version:number;
  clinics:Record<string,ClinicEdit>;
  articles:Record<string,{story:Story;draft:boolean}>;
  log:{time:string;action:string;label:string;path:string}[];
};
const file = 'data/local-editorial.json';
function blank():Changes {return {version:0,clinics:{},articles:{},log:[]}}
export function changes(): Changes {
  if (process.env.NODE_ENV !== 'development') return blank();
  try { return JSON.parse(readFileSync(file,'utf8')); }
  catch(e) {
    if ((e as NodeJS.ErrnoException).code==='ENOENT') return blank();
    throw e;
  }
}
export function commit(next:Changes, action:string,label:string,path:string) {
  if(process.env.NODE_ENV !== 'development' || changes().version !== next.version) return false;
  next.version++;
  next.log.unshift({action,label,path,time:new Date().toISOString()});
  next.log.length=Math.min(next.log.length,200);
  writeFileSync(file+'.tmp',JSON.stringify(next),{mode:0o600});
  renameSync(file+'.tmp',file);
  return true;
}
export function articles(edits=changes(), includeDrafts=false): Story[] {
  return [
    ...Object.values(edits.articles).filter(x=>includeDrafts||!x.draft).map(x=>x.story).reverse(),
    ...knowledgeArticles
      .filter(s=>!edits.articles[s.id])
      .map(s=>({...s,href:knowledgeArticlePath(s.id)})),
    ...stories.filter(s=>!edits.articles[s.id]),
  ];
}
