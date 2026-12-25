'use server';

import {headers} from 'next/headers';
import {revalidatePath} from 'next/cache';
import {randomUUID} from 'node:crypto';
import {changes,commit,articles} from '@/records/editorial';
import {baseRecords} from '@/records/data';
import {clinicDoctors} from '@/records/doctors';
import {sections,stories} from '@/records/learn-data';
import {services} from '@/prototype/model';

export async function update(form:FormData) {
  const h=await headers();
  const host=h.get('host');
  if(process.env.NODE_ENV!=='development'||!host||! /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
    || h.get('origin')!=='http://'+host) return '仅允许本地开发环境修改';
  const get=(key:string)=>String(form.get(key)??'').trim();
  const data=await baseRecords(), edits=changes();
  const kind=get('kind'), reset=get('intent')==='reset';
  const id=get('id'), index=get('index');
  if(!['save','reset',...(kind==='articles'?['draft']:[])].includes(get('intent'))) return '请选择保存方式';
  const conflict='内容已被修改，请刷新页面后重新编辑';
  if(String(edits.version)!==get('version')) return conflict;
  let label='',path='',action=reset?'恢复原始资料':'更新资料';
  if(kind==='articles'){
    const prev=articles(edits,true).find(s=>s.id===id);
    if(!prev && id!=='new') return '文章不存在';
    const key=prev?.id??'local-'+randomUUID();
    path='/admin?tab=articles&id='+key;
    if(reset){
      if(!stories.some(s=>s.id===id)) return '没有原始版本';
      delete edits.articles[id];
      label=prev!.title;
    }else{
      const title=get('title'), category=get('category'), tag=get('tag');
      const paragraphs=[get('p0'),get('p1'),get('p2')];
      if(!title||title.length>80||!sections.includes(category)||!tag||tag.length>20||
        paragraphs.some(v=>!v||v.length>2000)) return '请填写标题、分类、标签和三段正文';
      const draft=get('intent')==='draft';
      label=title;
      action=draft?'保存为草稿':'发布文章';
      const story={id:key,title,category,tag,paragraphs,source:prev?.source??'',
        heat:prev?.heat??0,date:new Date().toISOString().slice(5,10)};
      edits.articles[key]={story,draft};
    }
  }else{
    const row=data.byId.get(id);
    if(!row) return '医院不存在';
    const edit=edits.clinics[id]??={};
    path='/admin?tab='+kind+'&id='+id;
    label=edit.info?.name??row.name;
    if(kind==='clinics'){
      if(reset) delete edit.info;
      else {
        const name=get('name'),address=get('address');
        if(!name||name.length>120||address.length>250) return '请核对医院名称和地址';
        const city=get('city'), district=get('district');
        const region=data.rows.find(x=>x.city===city && x.province);
        if(city!==row.city && city && !region) return '请从目录中选择已有城市';
        if(district.length>64||get('hours').length>800) return '请缩短区县或营业时间';
        const hours=get('hours').split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
        edit.info={name,address,city,district,hours,province:city===row.city?row.province:region?.province??''};
        label=name;
      }
    }else if(kind==='doctors'){
      const d=clinicDoctors(row).find(v=>String(v.index)===index);
      if(!d) return '未找到排班';
      const key=d.href.split('/').pop()!;
      const docs=edit.doctors??={};
      path+='&index='+index;
      if(reset) delete docs[key];
      else{
        const name=get('name'), years=Number(get('years')), start=get('start'), end=get('end');
        const days=Array.from({length:7},(_,i)=>i).filter(i=>form.has('day'+i));
        if(!name||name.length>30||!get('years')||!Number.isInteger(years)||years<0||years>80||!days.length||
          ![start,end].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||end<=start)
          return '请核对姓名、年限和出诊日，结束时间需晚于开始时间';
        docs[key]={name,years,days,slot:start+'–'+end};
      }
      label+=' · '+(docs[key]?.name??d.name);
      if(!reset) action='更新医生排班';
    }else if(kind==='fees'){
      const service=services.find((_,i)=>String(i)===index);
      if(!service) return '未找到收费项目';
      const fees=edit.fees??={};
      path+='&index='+index;
      if(reset) delete fees[index];
      else if(form.has('missing')) fees[index]=null;
      else{
        const low=Number(get('low')),high=Number(get('high'));
        if(!get('low')||!get('high')||![low,high].every(Number.isSafeInteger)||low<0||low>high||high>1000000)
          return '请填写有效的整数价格，最高价不能低于最低价';
        fees[index]={low,high};
      }
      label+=' · '+service.name;
      if(!reset) action='更新院内收费';
    }else return '未知操作';
    if(!edit.info&&!Object.keys(edit.doctors??{}).length&&!Object.keys(edit.fees??{}).length) delete edits.clinics[id];
  }
  if(!commit(edits,action,label,path)) return conflict;
  revalidatePath('/','layout');
  return '';
}
