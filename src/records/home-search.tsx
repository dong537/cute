'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Search,ArrowRight} from 'lucide-react';
const modes=[
  ['hospitals','找医院','输入医院名称、商圈或服务关键词',['急诊','猫科','异宠','骨科','疫苗']],
  ['doctors','查医生','输入医生姓名、所属医院或科室',['全科门诊','猫科','犬科','口腔科']],
  ['learn','知识科普','搜索养宠知识或就诊指南',['初次就诊','疫苗','夜间急诊','口腔']],
] as const;
export function HomeSearch({city}:{city:string}){
  const [mode,setMode]=useState(0);
  const [page,label,hint,hot]=modes[mode];
  return <>
    <div className="searchtabs" role="group" aria-label="搜索类型">
      {modes.map((m,i)=><button key={m[0]} type="button" aria-pressed={mode===i} className={mode===i?'active':''} onClick={()=>setMode(i)}>{m[1]}</button>)}
    </div>
    <form className="searchbox" action={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/'}>
      <input type="hidden" name="page" value={page}/>
      {city&&<input type="hidden" name="city" value={city}/>}
      <Search size={20}/><input type="search" name="q" placeholder={hint} aria-label={label}/>
      <button className="primary">搜索 <ArrowRight size={17}/></button>
    </form>
    <div className="hotwords"><span>热门搜索</span>{hot.map(t=>
      <Link key={t} href={'/?'+new URLSearchParams({page,city,[mode===0?'tag':mode===1?'dept':'q']:t})} prefetch={false}>{t}</Link>)}</div>
  </>;
}
