import Link from 'next/link';
import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {LayoutDashboard,Hospital,Stethoscope,ReceiptText,BookOpen,History,ArrowUpRight,ChevronRight,Plus,Search,CheckCircle2} from 'lucide-react';
import {records,summarize} from '@/records/data';
import {doctorPage,clinicDoctors} from '@/records/doctors';
import {articles,changes} from '@/records/editorial';
import {sections,stories} from '@/records/learn-data';
import {days,services,money} from '@/prototype/model';
import {prices,roster,publicClinic} from '@/records/visit-model';
import {Editor} from './editor';
import './admin.css';

export const dynamic='force-dynamic';
export const metadata={title:'运营管理 · 宠医信源',robots:{index:false,follow:false}};
const menu=[
  ['overview','工作台',LayoutDashboard],['clinics','医院管理',Hospital],
  ['doctors','医生与排班',Stethoscope],['fees','院内收费',ReceiptText],
  ['articles','知识科普',BookOpen],['history','操作记录',History],
] as const;
type Params=Record<string,string>;
const fmt=(n:number)=>n.toLocaleString('zh-CN');
export default async function Admin({searchParams}:{searchParams:Promise<Params>}){
  const host=(await headers()).get('host')||'';
  if(process.env.NODE_ENV!=='development'||! /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) notFound();
  const p:Params=Object.fromEntries(Object.entries(await searchParams).filter(([,v])=>typeof v==='string'));
  const [tab,title]=menu.find(([k])=>k===p.tab)??menu[0];
  const data=await records(), edits=changes(), all=articles(edits,true);
  const search=typeof p.q==='string'?p.q.trim():'';
  const match=(s:string)=>s.toLowerCase().includes(search.toLowerCase());
  const clinic=data.byId.get(p.id);
  const article=tab==='articles', doctors=tab==='doctors', fees=tab==='fees';
  const story=all.find(s=>s.id===p.id);
  const page=Number.isSafeInteger(+p.n)?Math.max(1,+p.n):1;
  const hospital=doctors&&data.byId.has(p.hospital)?p.hospital:'';
  const href=(values:Params={})=>'/admin?'+new URLSearchParams({tab,q:search,n:String(page),hospital,...values});
  const draftCount=Object.values(edits.articles).filter(a=>a.draft).length;
  function logs(limit:number){
    return <div className="ops-log">{edits.log.length?edits.log.slice(0,limit).map((l,i)=>
      <Link key={i} href={l.path}><History size={16}/><div><b>{l.action}</b>　{l.label}</div><time>{new Date(l.time).toLocaleString('zh-CN',{hour12:false})}</time></Link>):
      <div className="ops-empty">暂无操作记录，保存修改后会显示在这里。</div>}</div>;
  }
  function overview(){
    const stats=[
      ['收录医院',data.rows.length,'clinics',Hospital],
      ['模拟医生',data.rows.length*3,'doctors',Stethoscope],
      ['已发布文章',all.length-draftCount,'articles',BookOpen],
      ['待发布草稿',draftCount,'articles',ReceiptText],
    ] as const;
    return <>
      <div className="ops-stats">{stats.map(([name,value,key,Icon],i)=>
        <Link key={name} href={'/admin?tab='+key+(i===3?'&draft=1':'')}>
          <span><Icon size={19}/></span><div>{name}<strong>{fmt(value)}</strong></div><ChevronRight size={16}/>
        </Link>)}</div>
      <div className="ops-grid">
        <section><div className="ops-line"><h2>医院分布</h2><small>按城市收录量排序</small></div>
          {data.cities.slice(0,7).map(([city,n])=><Link href={'/admin?tab=clinics&q='+encodeURIComponent(city)} className="ops-bar" key={city}>
            {city}<span><i style={{width:n/data.cities[0][1]*100+'%'}}/></span><b>{fmt(n)}</b>
          </Link>)}
        </section>
        <section><div className="ops-line"><h2>资料核对</h2><small>公开目录</small></div>
          {([['营业时间冲突','conflict',data.rows.filter(x=>x.conflict).length],['未列明地址','address',data.rows.filter(x=>!x.address).length],['未列明城市','city',data.rows.filter(x=>!x.city).length]] as const).map(([label,key,n])=>
            <Link key={key} className="ops-task" href={'/admin?tab=clinics&issue='+key}>{label}<b>{fmt(n)}</b><ChevronRight size={15}/></Link>)}
          <div className="ops-note">原始采集数据只读。修改仅在本地开发环境生效，医生、排班及收费为模拟资料。</div>
        </section>
      </div>
      <section><div className="ops-line"><h2>最近操作</h2><Link href="/admin?tab=history">全部记录 →</Link></div>{logs(5)}</section>
    </>;
  }
  const issue=['conflict','address','city'].includes(p.issue)?p.issue:'', draft=p.draft==='1'?'1':'';
  const back=href({issue,draft});
  async function directory(){
    const docs=doctors?await doctorPage({q:search,n:String(page),hospital}):null;
    const rows=article||docs?[]:data.rows.filter(x=>match([x.name,x.city,x.district,x.address].join(' '))&&
      (issue==='conflict'?x.conflict:issue==='city'?!x.city:issue==='address'?!x.address:true));
    const posts=article?all.filter(t=>match(t.title+t.category+t.tag)&&(!draft||edits.articles[t.id]?.draft)):[];
    const total=docs?.total??(article?posts.length:rows.length);
    const pages=Math.max(1,Math.ceil(total/12)), n=Math.min(page,pages);
    const range=<T,>(arr:T[])=>arr.slice((n-1)*12,n*12);
    const headings=article?['文章标题','分类','状态','日期']:doctors?['医生','所属医院','接诊方向','模拟排班']:['医院名称','地区',fees?'本院项目':'营业时间',fees?'价格状态':'资料状态'];
    function actions(id:string,path:string,index='',hidden=false){
      return <td><div className="ops-actions">{!hidden&&<Link href={path} target="_blank">查看</Link>}<Link scroll={false} href={back+'&id='+id+'&index='+index}>{fees?'管理项目':'编辑'}</Link></div></td>;
    }
    const filters:Params={conflict:'营业时间冲突',address:'未列明地址',city:'未列明城市'};
    return <section>
      <form className="ops-search" action="/admin">
        <input type="hidden" name="tab" value={tab}/>
        {hospital&&<><b>{data.byId.get(hospital)?.name}</b><input type="hidden" name="hospital" value={hospital}/></>}
        {issue&&<input type="hidden" name="issue" value={issue}/>}
        {draft&&<input type="hidden" name="draft" value="1"/>}
        <label><Search size={17}/><input type="search" name="q" defaultValue={search} aria-label="搜索" placeholder={article?'标题、分类或标签':doctors?'医生、科室或医院':'医院名称、城市或地址'}/></label>
        <button className="solid">查询</button>
        {article&&<Link href={'/admin?tab=articles'+(draft?'':'&draft=1')}>{draft?'全部文章':'仅看草稿'}</Link>}
        {(search||issue||draft||hospital)&&<Link href={'/admin?tab='+tab}>重置</Link>}
        <small>{issue?filters[issue]:draft?'草稿':''} 共 {fmt(total)} 条</small>
      </form>
      <div className="ops-scroll"><table><thead><tr>{headings.map(h=><th key={h}>{h}</th>)}<th>操作</th></tr></thead>
        <tbody>
        {range(rows).map(x=>{
          const count=fees?prices(x).filter(Boolean).length:0;
          return <tr key={x.id}><td><b>{x.name}</b><small>{x.address||'地址未列明'}</small></td><td>{x.city} {x.district}</td>
            <td>{fees?count+' 项有报价':summarize(x).hours||'未列明'}</td>
            <td><span className="ops-pill">{fees?(Object.keys(x.edit?.fees??{}).length?'已编辑':'模拟价格'):x.edit?.info?'已编辑':x.conflict?'待核对':'公开资料'}</span></td>
            {actions(x.id,'/merchants/'+x.id+(fees?'#charges':''))}</tr>;
        })}
        {docs?.items.map(d=><tr key={d.href}><td><b>{d.name}</b><small>{d.years} 年经验</small></td><td>{d.branch}</td><td>{d.focus.join(' · ')}</td>
          <td>{d.days.map(i=>days[i]).join('、')}<small>{d.slot}</small></td>{actions(d.hospital,d.href,String(d.index))}</tr>)}
        {range(posts).map(t=><tr key={t.id}><td><b>{t.title}</b><small>{t.tag}</small></td><td>{t.category}</td><td><span className="ops-pill">{edits.articles[t.id]?.draft?'草稿':'已发布'}</span></td><td>{t.date}</td>{actions(t.id,'/?page=learn&id='+t.id,'',edits.articles[t.id]?.draft)}</tr>)}
        </tbody></table></div>
      {!total&&<div className="ops-empty">暂无匹配记录，试试调整查询条件。</div>}
      {pages>1&&<div className="ops-pages">{n>1&&<Link href={href({issue,draft,n:String(n-1)})}>上一页</Link>}{n} / {pages}{n<pages&&<Link href={href({issue,draft,n:String(n+1)})}>下一页</Link>}</div>}
    </section>;
  }
  function editor(){
    if(!p.id||(!article&&!clinic)||tab==='overview'||tab==='history') return null;
    const index=p.index??'';
    let reset=false,fields;
    if(article){
      if(!story&&p.id!=='new') return null;
      reset=!!edits.articles[p.id]&&stories.some(t=>t.id===p.id);
      fields=<><label>文章标题<input name="title" required maxLength={80} defaultValue={story?.title}/></label>
        <div className="ops-split"><label>分类<select name="category" defaultValue={story?.category}>{sections.map(t=><option key={t}>{t}</option>)}</select></label>
        <label>标签<input name="tag" required maxLength={20} defaultValue={story?.tag}/></label></div>
        {['先看重点','留意细节','下一步怎么做'].map((t,i)=><label key={t}>{t}<textarea name={'p'+i} required rows={4} maxLength={2000} defaultValue={story?.paragraphs[i]}/></label>)}
        <small>转为草稿会从前台撤下文章。发布前请核对内容和资料来源。</small></>;
    }else if(clinic){
      if(doctors){
        const d=roster(publicClinic(summarize(clinic),clinic.edit))[Number(index)];
        if(!d) return null;
        reset=!!clinic.edit?.doctors?.[d.id];
        const [start,end]=d.slot.split('–');
        fields=<><p>{d.focus.join(' · ')} · 模拟数据</p>
          <div className="ops-split"><label>医生姓名<input name="name" required maxLength={30} defaultValue={d.name}/></label>
          <label>从业年限<input name="years" type="number" required min="0" max="80" defaultValue={d.years}/></label></div>
          <fieldset><legend>每周出诊日</legend>{days.map((t,i)=><label key={i}><input name={'day'+i} type="checkbox" defaultChecked={d.days.includes(i)}/>{t}</label>)}</fieldset>
          <div className="ops-split"><label>开始时间<input type="time" name="start" required defaultValue={start}/></label><label>结束时间<input type="time" name="end" required defaultValue={end}/></label></div></>;
      }else if(fees){
        const amounts=prices(clinic),k=Number(index),fee=amounts[k];
        if(index==='') fields=services.map((t,i)=><Link key={i} className="ops-task" href={back+'&id='+clinic.id+'&index='+i}>{t.name}<b>{money(amounts[i])}</b><ChevronRight size={16}/></Link>);
        else if(services[k]){
          reset=Object.hasOwn(clinic.edit?.fees??{},k);
          fields=<><h3>{services[k].name}</h3><small>{services[k].note}</small>
            <div className="ops-split">{['low','high'].map((f,i)=><label key={f}>{i?'最高':'最低'}价（元）<input type="number" min="0" max="1000000" name={f} defaultValue={i?fee?.high:fee?.low}/></label>)}</div>
            <label><input type="checkbox" name="missing" defaultChecked={!fee}/> 暂无报价（勾选后忽略金额）</label></>;
        }
      }else{
        reset=!!clinic.edit?.info;
        fields=<><label>医院名称<input required name="name" maxLength={120} defaultValue={clinic.name}/></label>
          <label>地址<textarea name="address" rows={3} maxLength={250} defaultValue={clinic.address}/></label>
          <div className="ops-split"><label>城市<input name="city" list="cities" defaultValue={clinic.city}/></label>
            <label>区县<input name="district" maxLength={64} defaultValue={clinic.district}/></label></div>
          <datalist id="cities">{data.cities.map(([c])=><option value={c} key={c}/>)}</datalist>
          <label>营业时间<textarea name="hours" rows={3} maxLength={800} placeholder="09:00-18:00" defaultValue={clinic.hours.join('\n')}/></label>
          <small>每行一个时段。修改城市后省份会随目录更新，原始信源保留不变。</small>
          <Link href={'/admin?tab=doctors&hospital='+clinic.id}>管理本院医生 →</Link>
          <Link href={'/admin?tab=fees&id='+clinic.id}>管理院内收费 →</Link></>;
      }
    }
    return <Editor key={p.id+index} title={p.id==='new'?'新建文章':title} reset={reset} article={article} back={fees&&index!==''?back+'&id='+p.id:back} list={fees&&index===''}>
      {p.done&&fees&&index===''&&<div role="status">已保存院内收费</div>}
      {clinic&&<b>{clinic.name}</b>}
      {Object.entries({version:edits.version,id:p.id,kind:tab,index}).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
      {fields}
    </Editor>;
  }
  return <div className="ops">
    <aside><Link href="/admin" className="ops-brand"><img src="/icon.svg" width="34" alt=""/>宠医信源</Link>
      <small>运营管理</small>
      <nav>{menu.map(([k,t,Icon])=><Link key={k} href={'/admin?tab='+k} aria-current={tab===k?'page':undefined}><Icon size={18}/>{t}</Link>)}</nav>
    </aside>
    <main><header><span>管理后台　/　{title}</span><Link href="/">返回前台 <ArrowUpRight size={16}/></Link></header>
      <div className="ops-content">
        <div className="ops-line"><div><h1>{title}</h1><small>本地开发环境 · 仅修改当前项目的展示数据</small></div>
          {(tab==='overview'||article)&&<Link className="solid" href="/admin?tab=articles&id=new"><Plus size={16}/>新建文章</Link>}
        </div>
        {p.done&&(!p.id||fees)&&<div role="status"><CheckCircle2 size={17}/>更改已保存</div>}
        {tab==='overview'?overview():tab==='history'?<section><h2>最近 200 条操作</h2>{logs(200)}</section>:await directory()}
        {editor()}
      </div>
    </main>
  </div>;
}
