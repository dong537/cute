import fs from 'node:fs';
import path from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {build} from 'esbuild';
const target=path.resolve('.deploy/pet-info');
const read=p=>fs.readFileSync(p,'utf8');
function put(p,v){
  fs.mkdirSync(path.dirname(target+'/'+p),{recursive:true});
  fs.writeFileSync(target+'/'+p,v)
}
const zipped=p=>JSON.parse(gunzipSync(fs.readFileSync(p)));
const save=(p,v)=>put('dist/'+p+'.bin',gzipSync(JSON.stringify(v)));
const rows=zipped('data/published/catalog.json.gz').filter(r=>r.type==='宠物医院');
const ids=new Set(rows.map(r=>r.id));
const index=zipped('data/hospital-index.json.gz');
save('hospitals',rows.map(r=>({...r,...(index[r.id]||{hours:[],links:0,extras:[]})})));
for(const file of fs.readdirSync('data/published/merchants').filter(f=>f.endsWith('.json.gz'))){
 const chunk={};
 for(const [id,m] of Object.entries(zipped('data/published/merchants/'+file))){
   if(!ids.has(id)) continue;
   const {hours,categories,services,scopes,registeredDates,registeredCapitals,addresses}=m;
   chunk[id]={hours,categories,services,scopes,registeredDates,registeredCapitals,addresses,
     sourceEvidence:m.sourceEvidence.map(({url,site})=>({url,site})),
     article:{claims:m.article.claims.map(({label,value,sources})=>({label,value,sources:sources.map(({url})=>({url}))}))}};
 }
 save(file.slice(0,2),chunk);
}
put('dist/icon.svg',read('src/app/icon.svg'));
put('dist/hero.png',fs.readFileSync('public/hero.png'));
const css=fs.readdirSync('.next/static/chunks').filter(f=>f.endsWith('.css')).map(f=>read('.next/static/chunks/'+f)).find(c=>c.includes('.hero-text'));
put('dist/ui.css',css);
for(const f of ['app/page.tsx','app/merchants/[id]/page.tsx','app/merchants/[id]/doctors/[doctorId]/page.tsx','components/correction.tsx','components/display.ts','prototype/model.ts',...fs.readdirSync('src/records').filter(f=>/\.tsx?$/.test(f)&&f!=='editorial.ts').map(f=>'records/'+f)]){
 let s=read('src/'+f);
 if(f==='records/data.ts'){
   s=s.slice(s.indexOf('import { sourceNames'));
   s=s.replace(/  const index: Record[\s\S]*?\.map\(\(x\) => \{[\s\S]*?\/\/ Some source/,'  const rows = (await loadJSON("hospitals")).map((x)=>{ const info=x; // Some source');
   s='import { loadJSON } from "../lib/directory";\n'+s;
 }
 if(f==='records/shared.tsx')s=s.replace('export async function Shell','export let current; export async function prepare(){current=await records()}\nexport function Shell').replace('const { cities } = await records();','const { cities } = current;');
 put('src/'+f,s);
}
put('src/records/editorial.ts',"import {stories} from './learn-data'; export const articles=()=>stories; export const changes=()=>({clinics:{}});");
put('src/lib/directory.ts',`
export async function loadJSON(name){
 const r=await fetch('/'+name+'.bin');
 if(!r.ok) throw Error('数据暂时无法加载');
 return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()
}
export const getMerchant=async id=>/^pet_[a-f0-9]+$/.test(id)?(await loadJSON(id.slice(-2)))[id]:null;
export const getManifest=()=>({asOf:${JSON.stringify(JSON.parse(read('data/published/manifest.json')).asOf)}});
`);
put('src/navigation.tsx',`
export function notFound(){throw Error('未找到该档案')}
export function redirect(url){location.replace(url);throw Error('正在跳转')}
export default function Link({href,scroll,prefetch,...rest}){
 if(href.startsWith('/merchants/')){
   const [path,hash]=href.split('#');
   href='/?profile='+encodeURIComponent(path)+(hash?'#'+hash:'');
 }
 return <a href={href} {...rest}/>
}
`);
put('src/main.tsx',`
import {createRoot} from 'react-dom/client';
import Home from './app/page';
import Hospital from './app/merchants/[id]/page';
import Doctor from './app/merchants/[id]/doctors/[doctorId]/page';
import {prepare} from './records/shared';
const root=createRoot(document.querySelector('main'));
let generation=0;
async function render(){
 const version=++generation;
 try{
   const q=Object.fromEntries(new URLSearchParams(location.search));
   const [,_,id,,doctorId]=(q.profile||'').split('/');
   const props={params:{id,doctorId}};
   await prepare();
   const view=await (doctorId?Doctor(props):id?Hospital(props):Home({searchParams:q}));
   if(version!==generation)return;
   root.render(<div key={location.search}>{view}</div>);
   if(location.hash)requestAnimationFrame(()=>requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView()));
 }catch(e){root.render(<div className="pending">{e.message} · <a href="/">返回首页</a></div>)}
}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');
 if(!a||a.target||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.origin!==location.origin||a.pathname!=='/'||a.getAttribute('href').startsWith('#'))return;
 e.preventDefault();history.pushState({},'',a.href);render();window.scrollTo({top:0,behavior:'instant'});
});
addEventListener('popstate',()=>render());
render();
`);
put('dist/index.html','<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>宠医信源 · 全国宠物医院目录</title><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/ui.css"><style>.pending{padding:22vh 10vw;text-align:center;color:#2166eb}.pending img{margin:0 auto 16px;width:48px}</style></head><body><main><div class="pending"><img src="/icon.svg" alt="">正在载入宠物医院目录…</div></main><script defer src="/site.js"></script></body></html>');
put('tsconfig.json',JSON.stringify({compilerOptions:{paths:{'@/*':['./src/*']},jsx:'react-jsx'}}));
await build({absWorkingDir:target,entryPoints:['src/main.tsx'],bundle:true,alias:{'next/link':'./src/navigation.tsx','next/navigation':'./src/navigation.tsx'},jsx:'automatic',define:{'process.env.NEXT_PUBLIC_BASE_PATH':'""','process.env.NODE_ENV':'"production"'},minify:true,outfile:'dist/site.js'});
