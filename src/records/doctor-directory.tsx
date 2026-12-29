'use client';
import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { CalendarDays, ChevronRight, Heart, MapPin, Search } from 'lucide-react';
import { days } from '@/prototype/model';
import type { Doctor, doctorPage } from './doctors';

const key = 'vet-clinic-doctors-1';
function subscribe(fn:()=>void) {
  window.addEventListener('storage',fn);
  return ()=>window.removeEventListener('storage',fn);
}
function read() {
  try {return localStorage.getItem(key)} catch {return null}
}
function useSaved():Doctor[] {
  const value=useSyncExternalStore(subscribe,read,()=>null);
  try {return JSON.parse(value||'[]')} catch {return []}
}
function Card({d}:{d:Doctor}) {
  const saved=useSaved(),active=saved.some(v=>v.href===d.href);
  function toggle(){
    try {
      localStorage.setItem(key,JSON.stringify(active?saved.filter(v=>v.href!==d.href):[d,...saved]));
      window.dispatchEvent(new Event('storage'));
    } catch {alert('浏览器无法保存收藏。')}
  }
  return <article className="panel doc-card linked-doctor">
    <div className="flexrow">
      <Link className="doctor-identity" href={d.href} prefetch={false}>
        <span className={'avatar tone'+d.index}>{d.name[0]}</span>
        <div><b className="title">{d.name}</b><small>从业 {d.years} 年 · 模拟医生</small></div>
      </Link>
      <button className={'fav '+(active?'liked':'')} onClick={toggle} aria-pressed={active} aria-label={active?'取消收藏医生':'收藏医生'}><Heart size={19} fill={active?'currentColor':'none'}/></button>
    </div>
    <div className="tags">{d.focus.map(t=><span className="badge" key={t}>{t}</span>)}</div>
    <Link className="doctor-branch" href={'/merchants/'+d.hospital} prefetch={false}>
      <MapPin size={16}/><span>{d.branch}<small>{[d.city,d.district].filter(Boolean).join(' · ')}</small></span><ChevronRight size={15}/>
    </Link>
    <div className="doc-week"><CalendarDays size={15}/>{d.days.map(n=>days[n]).join('、')} · {d.slot}</div>
    <div className="head"><Link className="link" href={d.href} prefetch={false}>医生详情<ChevronRight size={14}/></Link></div>
  </article>
}
export function SavedDoctors(){
  const saved=useSaved();
  return <details className="panel"><summary>收藏医生（{saved.length}）</summary>
    <div className="doc-grid">{saved.map(d=><Card d={d} key={d.href}/>)}</div>
    <Link className="link" href="/?page=doctors">查医生 →</Link>
  </details>
}
export function DoctorDirectory({p,result}:{p:Record<string,string>;result:Awaited<ReturnType<typeof doctorPage>>}){
  const {n,pages,total,items,branch}=result;
  function link(next:Record<string,string>){
    return '/?'+new URLSearchParams(Object.entries({...p,n:'',...next}).filter(([,v])=>v));
  }
  function options(label:string,k:string,values:string[]){
    return <div className="choice-row"><b>{label}</b><div className="tags">
      {['',...values].map(v=><Link key={v} prefetch={false} className={(p[k]||'')===v?'active':''} href={link({[k]:v})}>{v||'全部'}</Link>)}
    </div></div>
  }
  return <div className="journey stack doctors-list">
    <div className="sim-bar"><span>模拟数据</span>所属医院来自公开目录。医生及排班为模拟数据，实际出诊请向医院核实。</div>
    <div className="panel stack">
      <form className="searchbox" action={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/'}>
        {Object.entries(p).filter(([k])=>!['q','n'].includes(k)).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}
        <Search size={19}/><input type="search" aria-label="搜索医生、科室或医院" name="q" defaultValue={p.q} key={p.q||''} placeholder="搜索医生、科室或医院"/>
        <button className="primary">搜索</button>
      </form>
      {branch&&<Link className="link" href={link({hospital:''})}>{branch} ×</Link>}
      {options('宠物方向','pet',['猫','犬','异宠'])}
      {options('专科方向','dept',['全科门诊','猫科','犬科','异宠','骨科','眼科','口腔科','皮肤科','内科','外科'])}
      {options('出诊日期','weekday',days)}
    </div>
    <div className="head"><b>{p.city||'全国'} · {total.toLocaleString('zh-CN')} 条模拟出诊记录</b>
      <Link href="/?page=doctors">重置筛选</Link>
      <select aria-label="医生排序" value={p.sort||''} onChange={e=>location.assign((process.env.NEXT_PUBLIC_BASE_PATH || '') + link({sort:e.target.value}))}>
        <option value="">默认排序</option><option value="years">经验优先</option>
      </select>
    </div>
    {items.length?<div className="doc-grid">{items.map(d=><Card key={d.href} d={d}/>)}</div>:<div className="panel empty">没有匹配的医生，请调整搜索条件。</div>}
    {pages>1&&<div className="pages">{n>1&&<Link href={link({n:String(n-1)})}>上一页</Link>}<span>第 {n} / {pages} 页</span>{n<pages&&<Link href={link({n:String(n+1)})}>下一页</Link>}</div>}
  </div>
}
