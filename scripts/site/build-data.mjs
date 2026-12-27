#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const SOURCE_NAMES={bagong:'八公',achong:'爱宠网',apwol:'动物星球',mengchong:'萌宠网',uchongs:'优宠网',
  cnbzfw:'中殡网',ixuanmu:'爱选墓',mxttx:'墓讯通',fsygroup:'福寿园',yzgmw:'殡仪用品网',
  jnmudi:'济南墓地网',lingyuan024:'沈阳陵园网',ixuanmu_cn:'爱选墓资讯',zangli:'葬礼网'};
const SOURCE_HOSTS={bagong:'bagong.cn',achong:'achong.net',apwol:'apwol.com',mengchong:'mengchong.cn',uchongs:'uchongs.com',
  cnbzfw:'cnbzfw.com',ixuanmu:'ixuanmu.com',mxttx:'mxttx.com',fsygroup:'fsygroup.com',yzgmw:'yzgmw.com',
  jnmudi:'jnmudi.com',lingyuan024:'lingyuan024.com',ixuanmu_cn:'ixuanmu.cn',zangli:'zangli.com'};
const ID=/^(?:pet|funeral)_[a-f0-9]{24}$/;
const unique=values=>[...new Set(values)];
const list=value=>Array.isArray(value)?value:value==null?[]:[value];

function publicText(value,max=1200){
  if(typeof value!=='string'&&typeof value!=='number')return '';
  return String(value).normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g,' ')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,'[已移除联系邮箱]')
    .replace(/(?<!\d)(?:\+?86[-\s]?)?1[3-9](?:[-\s]?\d){9}(?!\d)/g,'[已移除联系电话]')
    .replace(/(?<!\d)\(?0\d{2,3}\)?[-\s]?\d{7,8}(?!\d)/g,'[已移除联系电话]')
    .replace(/(?<!\d)(?:400|800)[-\s]?\d{3}[-\s]?\d{4}(?!\d)/g,'[已移除联系电话]')
    .replace(/(?:联系电话|电话|手机|tel|phone)\s*[:：]\s*[+\d()（）\s-]{5,30}/gi,'[已移除联系电话]')
    .replace(/(?:微信|wechat|QQ|联系人|法定代表人|法人)\s*[:：]\s*[^,，;；。]{1,80}/gi,'[已移除个人联系信息]')
    .replace(/(?:[A-Z]:[\\/]|\\\\)[^\s,，;；]+/gi,'[已移除本机路径]')
    .replace(/\s+/g,' ').trim().slice(0,max);
}
function merchantExclusionReason(row){
  if(row.isolated||row.provider_type==='personal_or_unverified')return 'private';
  const name=publicText(row.name,400);
  if(/^(?:[?\uFFFD]|\(名称未识别\))|\?{2,}/.test(name))return 'name_quality';
  return null;
}
function texts(value,max=1200){return unique(list(value).map(item=>publicText(typeof item==='object'?item?.value:item,max)).filter(Boolean));}
function publicUrl(value){
  if(typeof value!=='string'||value.length>2000)return null;
  try{
    const url=new URL(value);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.')
      ||/^(?:localhost|127\.|0\.|10\.|192\.168\.)/i.test(url.hostname))return null;
    if([...url.searchParams.keys()].some(key=>/token|secret|password|email|phone|mobile|tel|contact|auth/i.test(key)))return null;
    if([...url.searchParams.values()].some(text=>/(?<!\d)1[3-9]\d{9}(?!\d)|[^\s]+@[^\s]+\.[a-z]{2,}/i.test(text))
      ||/(?:token|secret|password|email|phone|mobile|tel|contact|auth)\s*=/i.test(url.hash))return null;
    return url.href;
  }catch{return null;}
}
function validId(value){if(typeof value!=='string'||!ID.test(value))throw new Error('Invalid stable record_id');return value;}
function sourceSite(value){return typeof value==='string'&&/^[a-z0-9_-]{1,40}$/.test(value)?value:'unknown';}
function sourceEvidence(row){
  const found=new Map();const sites=list(row.source_sites).map(sourceSite);
  function add(site,value){const url=publicUrl(value);if(url)found.set(site+'\t'+url,{site,url});}
  for(const key of ['addresses','categories','services','hours','business_scopes','registered_dates','registered_capitals','descriptions','facts','regions'])
    for(const item of list(row[key]))if(item&&typeof item==='object')add(sourceSite(item.source_site),item.source_url);
  for(const value of list(row.source_urls)){
    const url=publicUrl(value);if(!url)continue;const host=new URL(url).hostname;
    const matched=sites.find(site=>host===SOURCE_HOSTS[site]||host.endsWith('.'+SOURCE_HOSTS[site]));
    add(matched??(sites.length===1?sites[0]:'unknown'),url);
  }
  return [...found.values()].sort((a,b)=>a.site.localeCompare(b.site)||a.url.localeCompare(b.url));
}
function sourceDate(row){
  const valid=list(row.collected_at).map(value=>typeof value==='string'?Date.parse(value):NaN).filter(Number.isFinite);
  return valid.length?new Date(Math.max(...valid)).toISOString():'';
}
function location(row){
  const region=list(row.regions).find(item=>item&&typeof item==='object')??{};
  return {province:publicText(region.province,80),city:publicText(region.city,80),district:publicText(region.district,80)};
}
function fieldFacts(row,pattern){return list(row.facts).filter(item=>pattern.test(String(item?.label??'').replace(/[\s:：]/g,'')));}
function classify(row,kind,categories,services){
  if(kind==='funeral'){
    if(row.record_type!=='facility')return '殡葬商家';
    const types=texts(row.facility_types,80);
    const explicit=types.find(value=>/^(?:陵园|墓园|公墓|经营性公墓|公益性公墓|经营性墓园|公益性墓园|经营性陵园|公益性陵园|殡仪馆|殡葬服务中心|殡仪服务中心|骨灰堂|骨灰楼|骨灰寄存堂|骨灰寄存楼|骨灰存放设施)$/.test(value));
    if(explicit)return explicit;
    return types.includes('cemetery')?'公墓':'殡葬机构';
  }
  const values=categories.concat(services).join(' ');
  if(/医院|诊所|诊疗/.test(values))return '宠物医院';
  if(/善终|火化|殡葬|无害化/.test(values))return '宠物善终';
  if(/寄养/.test(values))return '宠物寄养';
  if(/美容|洗护|店铺|用品/.test(values))return '宠物店铺';
  return '宠物服务';
}
function matchingSources(items,value,max){
  const found=new Map();
  for(const item of list(items)){
    if(!item||typeof item!=='object')continue;
    if(publicText(item.value,max)!==value)continue;
    const url=publicUrl(item.source_url);if(!url)continue;
    const source={site:sourceSite(item.source_site),url};found.set(source.site+'\t'+source.url,source);
  }
  return [...found.values()].sort((a,b)=>a.site.localeCompare(b.site)||a.url.localeCompare(b.url));
}
function articleClaims(row,detail,kind){
  const claims=[];const add=(label,value,sources)=>{if(value)claims.push({label,value,sources});};
  const identitySources=new Map();
  for(const item of list(row.source_records)){
    if(!item||typeof item!=='object'||publicText(item.name??item.merchant_name,400)!==detail.name)continue;
    for(const raw of [item.source_url,item.merchant_url,item.record_url,item.final_url]){
      const url=publicUrl(raw);if(!url)continue;const source={site:sourceSite(item.source_site),url};identitySources.set(source.site+'\t'+url,source);
    }
  }
  add('机构或商家名称',detail.name,[...identitySources.values()].sort((a,b)=>a.site.localeCompare(b.site)||a.url.localeCompare(b.url)));
  const region=list(row.regions).find(item=>item&&typeof item==='object')??{};
  const place=unique([detail.province,detail.city,detail.district].filter(Boolean)).join(' · ');
  if(place){const url=publicUrl(region.source_url);add('来源地区',place,url?[{site:sourceSite(region.source_site),url}]:[]);}
  const claimFields=[
    ['地址',detail.addresses,row.addresses,600],['分类',detail.categories,row.categories,120],
    ['服务标签',detail.services,row.services,180],['营业时间',detail.hours,row.hours,300],
    ['经营范围',detail.scopes,kind==='pet'?fieldFacts(row,/^(经营范围|业务范围)$/):row.business_scopes,1200],
    ['登记日期',detail.registeredDates,kind==='pet'?fieldFacts(row,/^(成立日期|注册日期|登记日期)$/):row.registered_dates,100],
    ['注册资本',detail.registeredCapitals,kind==='pet'?fieldFacts(row,/^注册资本$/):row.registered_capitals,100]
  ];
  for(const [label,values,rawItems,max]of claimFields)for(const value of values){
    let outputLabel=label;
    if(list(rawItems).some(item=>{const raw=typeof item==='object'?item?.value:item;return publicText(raw,max)===value&&publicText(raw,Number.MAX_SAFE_INTEGER).length>max;}))outputLabel+='（节选）';
    add(outputLabel,value,matchingSources(rawItems,value,max));
  }
  return claims;
}
function contactChecklist(detail,recordType,kind){
  if(kind==='pet'){
    if(detail.type==='宠物医院')return {specific:true,paragraphs:['确认本次接诊地点、预约时段和可接诊的动物种类；如需夜间服务，单独确认当日安排。','向机构核对接诊人员及相关执业资料，并索取项目费用和票据说明；目录分类不证明诊疗能力。','本页不提供诊断或治疗建议，具体医疗问题应向实际接诊的兽医确认。']};
    if(detail.type==='宠物寄养')return {specific:true,paragraphs:['确认接收的宠物类型、入住起止时间、住宿方式、照护人员和现场环境。','提前约定喂养及物品交接、异常情况通知和接回安排，并确认当期可接待情况。','索取寄养收费明细、取消规则和书面服务约定，核对履约地点与签约主体。']};
    if(detail.type==='宠物店铺')return {specific:true,paragraphs:['购买零售商品前核对具体规格、材质、适用对象、库存、价格及退换条件。','如选择美容或洗护，先确认服务项目、接待时间、交接安排和费用，不从分类推断所有项目都在提供。','确认实际营业地址、收款主体和售后途径；目录信息不代表商品质量或真伪已核验。']};
    if(detail.type==='宠物善终')return {specific:true,paragraphs:['确认接运范围、服务对象交接方式、实际承办主体和处理场所。','逐项约定服务方式、交接记录、返回物及后续凭证，避免仅凭套餐名称理解服务内容。','索取接运及各项服务的费用明细、额外收费条件和书面约定，并核对对方提供的相关资料。']};
    return {specific:false,paragraphs:['联系前核对当前联系人、营业地点、实际服务内容、费用和取消规则；对来源未注明的事项直接向服务方确认。']};
  }
  if(recordType==='facility')return {specific:true,paragraphs:['核对当前运营主体、实际接待地址、预约方式和本次可承办项目；要求对方出示适用的主体与许可资料。','索取服务项目、价格明细、合同和票据说明，确认后续维护及退改安排。','如涉及墓位或格位，单独核对使用约定、期限及维护费用；通过当地主管部门公开信息复核适用要求，本目录不作许可或资质结论。']};
  const scope=detail.scopes.concat(detail.categories,detail.services).join(' ');
  if(/殡葬用品|用品销售|墓碑|墓石|骨灰盒|寿衣|石材|祭祀用品|殡仪用品/.test(scope))
    return {specific:true,paragraphs:['按本次采购清单核对商品名称、材质、规格尺寸、样品及供应主体。','询问起订量、定制要求、交期、验收方式，以及报价是否包含税费和运费。','索取材质或质量资料、开票和退换说明；来源列示的经营范围不等同于产品认证。']};
  if(/殡葬服务|礼仪|殡仪|安葬|海葬|墓园服务/.test(scope))
    return {specific:true,paragraphs:['确认本次承办主体、承接项目、履约地点和服务时段，不从经营范围推断所有项目均可立即办理。','逐项核对基础费用、可能的额外收费、合同、票据及交接记录。','提前约定退改安排并核对对方提供的相关资料；目录不对许可、资质或当前服务能力作结论。']};
  return {specific:false,paragraphs:['联系前核对实际经营主体、服务或商品范围、履约地点、费用口径、合同/票据和售后安排；对目录未列明的事项直接确认。']};
}
function makeArticle(detail,row,kind){
  const place=unique([detail.province,detail.city,detail.district].filter(Boolean)).join(' · ');
  const claims=articleClaims(row,detail,kind);const checklist=contactChecklist(detail,row.record_type,kind);
  const lead=detail.name+'的来源资料'+(place?'列示地区为'+place:'尚未提供可确认的行政地区')+'。本页由本站资料整理流程依据所列来源自动整理，供联系前核对；尚未人工审核。';
  const sections=[];
  const basics=[];
  if(detail.addresses.length)basics.push('来源列示地址：'+detail.addresses.join('；')+'。');
  if(detail.categories.length)basics.push('来源分类：'+detail.categories.join('、')+'。');
  if(detail.hours.length)basics.push('来源列示营业时间：'+detail.hours.join('；')+'。到访前请再次确认。');
  if(basics.length)sections.push({heading:'公开资料',paragraphs:basics});
  const services=[];
  if(detail.services.length)services.push('来源列示服务标签：'+detail.services.join('、')+'。');
  for(const scope of detail.scopes){const excerpt=claims.some(claim=>claim.label==='经营范围（节选）'&&claim.value===scope);services.push('来源陈述的经营或业务范围'+(excerpt?'节选':'')+'：'+scope+'。');}
  if(services.length)sections.push({heading:'服务与经营范围来源陈述',paragraphs:services});
  const registration=[];
  if(detail.registeredDates.length)registration.push('来源列示登记日期：'+detail.registeredDates.join('；')+'。');
  if(detail.registeredCapitals.length)registration.push('来源列示注册资本：'+detail.registeredCapitals.join('；')+'。');
  if(registration.length)sections.push({heading:'登记资料来源陈述',paragraphs:registration});
  const missing=[];
  if(!detail.addresses.length)missing.push('商业营业地址');
  if(!detail.services.length&&!detail.scopes.length)missing.push('明确服务或经营范围');
  if(!detail.hours.length)missing.push('营业时间');
  const status=[];
  if(missing.length)status.push('当前资料缺少'+missing.join('、')+'，不能据此补充推断。');
  if(detail.qualityFlags.some(flag=>/conflict/.test(flag)))status.push('来源记录存在待核对的字段冲突，请以实际场所和有效文件复核。');
  status.push('这些信息来自第三方目录快照，尚未独立核验当前经营状态、服务能力或许可有效性。');
  sections.push({heading:'资料完整性与核对事项',paragraphs:status});
  sections.push({heading:'联系前核对事项',paragraphs:checklist.paragraphs});
  return {title:detail.name+'：公开资料与来源核对',lead,sections,claims,contentPolicy:{skill:'seo-content',version:'2.5.0',framework:'E-E-A-T',policyRevision:'2026-11-29-v2',generationMode:'evidence_rules',humanReviewed:false},checks:{hasIdentity:Boolean(detail.id&&detail.name),hasTraceableFacts:claims.some(claim=>claim.sources.length>0),hasDataDate:Boolean(detail.asOf),hasSpecificChecklist:checklist.specific},reviewStatus:'not_human_reviewed',dataAsOf:detail.asOf};
}

export function projectMerchant(row,kind){
  if(kind!=='pet'&&kind!=='funeral')throw new Error('kind must be pet or funeral');
  if(merchantExclusionReason(row))return null;
  const id=validId(row.record_id);
  if(!id.startsWith(kind==='pet'?'pet_':'funeral_'))throw new Error('Record ID does not match industry');
  if(kind==='funeral'&&!['merchant','facility'].includes(row.record_type))throw new Error('Expected a funeral merchant or facility');
  const name=publicText(row.name,400);if(!name)throw new Error('Merchant is missing its public name');
  const categories=texts(row.categories,120);const services=texts(row.services,180);
  const detail={id,name,...location(row),type:classify(row,kind,categories,services),addresses:texts(row.addresses,600),
    categories,services,hours:texts(row.hours,300),
    scopes:texts(kind==='funeral'?row.business_scopes:fieldFacts(row,/^(经营范围|业务范围)$/)),
    registeredDates:texts(kind==='funeral'?row.registered_dates:fieldFacts(row,/^(成立日期|注册日期|登记日期)$/),100),
    registeredCapitals:texts(kind==='funeral'?row.registered_capitals:fieldFacts(row,/^注册资本$/),100),
    sourceEvidence:sourceEvidence(row),asOf:sourceDate(row),
    qualityFlags:unique(list(row.quality_flags).filter(value=>typeof value==='string'&&/^[a-z0-9_]{1,100}$/.test(value))),
    summary:'',article:null,relatedProductIds:unique(list(row.related_product_ids).map(validId))};
  const place=unique([detail.province,detail.city,detail.district].filter(Boolean)).join('·');
  detail.summary=detail.name+(place?'，来源地区：'+place:'')+(detail.addresses.length?'；列示地址：'+detail.addresses[0]:'')+'。';
  detail.article=makeArticle(detail,row,kind);
  const sources=new Map(detail.sourceEvidence.map(source=>[source.site+'\t'+source.url,source]));
  for(const claim of detail.article.claims)for(const source of claim.sources)sources.set(source.site+'\t'+source.url,source);
  detail.sourceEvidence=[...sources.values()].sort((a,b)=>a.site.localeCompare(b.site)||a.url.localeCompare(b.url));
  if(!detail.sourceEvidence.length)detail.qualityFlags.push('missing_public_source');
  return detail;
}

function snapshot(path){
  const info=statSync(path);const fd=openSync(path,'r');const hash=createHash('sha256');
  try{
    if(info.size){const last=Buffer.alloc(1);readSync(fd,last,0,1,info.size-1);if(last[0]!==10)throw new Error('Incomplete JSONL final line: '+basename(path));}
    const buffer=Buffer.allocUnsafe(1024*1024);let bytes;
    while((bytes=readSync(fd,buffer,0,buffer.length,null)))hash.update(buffer.subarray(0,bytes));
  }finally{closeSync(fd);}
  return {file:basename(path),bytes:info.size,sha256:hash.digest('hex'),mtime:info.mtime.toISOString()};
}
function* strictJsonl(path){
  const fd=openSync(path,'r');const decoder=new StringDecoder('utf8');const buffer=Buffer.allocUnsafe(64*1024);
  let pending='';let number=0;let bytes;
  try{
    while((bytes=readSync(fd,buffer,0,buffer.length,null))){
      pending+=decoder.write(buffer.subarray(0,bytes));let newline;
      while((newline=pending.indexOf('\n'))>=0){
        const text=pending.slice(0,newline).replace(/\r$/,'');pending=pending.slice(newline+1);number++;
        if(!text.trim())continue;let row;
        try{row=JSON.parse(text);}catch{throw new Error('Invalid JSONL '+basename(path)+':'+number);}
        if(!row||typeof row!=='object'||Array.isArray(row))throw new Error('Invalid JSONL object '+basename(path)+':'+number);
        yield row;
      }
    }
    pending+=decoder.end();if(pending)throw new Error('Incomplete JSONL final line: '+basename(path));
  }finally{closeSync(fd);}
}
function buffered(path){
  let pending='';writeFileSync(path,'');
  return {write(value){pending+=value;if(pending.length>=64*1024)this.flush();},flush(){if(pending){appendFileSync(path,pending,'utf8');pending='';}}};
}
function writeGzip(path,value){writeFileSync(path,gzipSync(JSON.stringify(value),{level:9}));}
function countEntries(map){return [...map.entries()].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'zh-CN'));}
function parameters(row){
  const result={};
  for(const raw of list(row.source_records))for(const [key,value]of Object.entries(raw?.public_fields?.parameters??{})){
    if(/电话|手机|邮箱|微信|联系|法人|证件|坐标|图片|image|email|phone|contact|url|网址|author/i.test(key))continue;
    const label=publicText(key,100);const content=publicText(value,500);
    if(label&&content)result[label]=content;
  }
  return result;
}
function projectProduct(row){
  if(row.record_type!=='product')throw new Error('Expected product record');
  return {id:validId(row.record_id),name:publicText(row.name,400),businessIds:unique(list(row.related_business_ids).map(validId)),
    parameters:parameters(row),prices:texts(row.prices,160),sourceUrls:unique(sourceEvidence(row).map(item=>item.url)),asOf:sourceDate(row)};
}
function newsTitle(value){
  return publicText(typeof value==='string'?value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,''):value,400);
}
function projectNews(row){
  if(row.record_type!=='article')throw new Error('Expected article record');
  const originals=[];
  for(const item of list(row.source_records))if(item?.page_kind==='detail'&&item?.record_type==='article'&&newsTitle(item.name)===newsTitle(row.name))
    for(const value of [item.record_url,item.source_url,item.final_url,item.request_url]){const url=publicUrl(value);if(url)originals.push(url);}
  const published=list(row.source_records).map(item=>publishedDate(item?.published_at,item?.source_site)).find(Boolean)??null;
  return {id:validId(row.record_id),title:publicText(row.name,400),categories:texts(row.categories,120),
    sourceUrls:unique(originals.concat(sourceEvidence(row).map(item=>item.url))),publishedAt:published};
}
function publishedDate(value,site){
  if(typeof value!=='string')return null;
  if(/^\d{4}-\d{2}-\d{2}$/.test(value))return Number.isFinite(Date.parse(value+'T00:00:00Z'))?value:null;
  const match=value.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:?\d{2})?$/i);
  if(!match)return null;
  const zone=match[3]??(Object.hasOwn(SOURCE_HOSTS,site)?'+08:00':null);if(!zone)return null;
  const normalized=match[1]+'T'+match[2]+zone;
  return Number.isFinite(Date.parse(normalized))?normalized:null;
}
function projectRelation(row){
  if(!['product_supplier','source_claimed_company_relationship'].includes(row.relation_type))throw new Error('Unsupported relationship type');
  const claim=row.claim?{name:publicText(row.claim.company_name??row.claim.name,300),relation:publicText(row.claim.relation,100),status:'source_claimed'}:null;
  return {type:row.relation_type,fromId:validId(row.from_id),toId:row.to_id==null?null:validId(row.to_id),
    sourceSite:sourceSite(row.source_site),sourceUrl:publicUrl(row.source_url),
    matchBasis:publicText(row.match_basis,100),claim,verified:false};
}

export function buildData({kind,input,output}){
  if(!['pet','funeral'].includes(kind))throw new Error('--kind must be pet or funeral');
  if(!input||!output)throw new Error('--input and --output are required');
  input=resolve(input);output=resolve(output);
  if(existsSync(output))throw new Error('Output exists; select a new directory: '+output);
  if(output===input||output.startsWith(input+sep))throw new Error('Output must not be inside the frozen input directory');
  const names=kind==='pet'?['merchants-clean.jsonl']:['businesses-clean.jsonl','products-clean.jsonl','articles-clean.jsonl','relations.jsonl'];
  const inputs=names.map(name=>snapshot(join(input,name)));
  mkdirSync(dirname(output),{recursive:true});let work=mkdtempSync(join(dirname(output),'.'+basename(output)+'-tmp-'));
  try{
    const buckets=join(work,'buckets');mkdirSync(buckets);mkdirSync(join(work,'merchants'));
    const bucketWriters=new Map();const catalog=[];const ids=new Set();const productReferences=new Set();
    const provinces=new Map();const types=new Map();const sources=new Map();let asOf='';let inputMerchants=0;let excludedPrivate=0;let excludedNameQuality=0;
    for(const raw of strictJsonl(join(input,names[0]))){
      inputMerchants++;const exclusion=merchantExclusionReason(raw);
      if(exclusion==='private'){excludedPrivate++;continue;}
      if(exclusion==='name_quality'){excludedNameQuality++;continue;}
      const detail=projectMerchant(raw,kind);
      if(ids.has(detail.id))throw new Error('Duplicate merchant identity: '+detail.id);ids.add(detail.id);
      for(const productId of detail.relatedProductIds)productReferences.add(productId);
      if(detail.asOf>asOf)asOf=detail.asOf;
      const sourceIds=unique(detail.sourceEvidence.map(item=>item.site));
      for(const site of sourceIds)sources.set(site,(sources.get(site)??0)+1);
      provinces.set(detail.province||'地区未提供',(provinces.get(detail.province||'地区未提供')??0)+1);
      types.set(detail.type,(types.get(detail.type)??0)+1);
      catalog.push({id:detail.id,name:detail.name,province:detail.province,city:detail.city,district:detail.district,
        type:detail.type,address:detail.addresses[0]??'',categories:detail.categories,services:detail.services,asOf:detail.asOf,sources:sourceIds});
      const shard=detail.id.slice(-2);
      if(!bucketWriters.has(shard))bucketWriters.set(shard,buffered(join(buckets,shard+'.jsonl')));
      bucketWriters.get(shard).write(JSON.stringify(detail)+'\n');
    }
    for(const bucketWriter of bucketWriters.values())bucketWriter.flush();
    const products=[];const news=[];const relations=[];const additionalIds=new Set();
    if(kind==='funeral'){
      for(const raw of strictJsonl(join(input,'products-clean.jsonl'))){
        const product=projectProduct(raw);if(ids.has(product.id)||additionalIds.has(product.id))throw new Error('Duplicate product identity');
        additionalIds.add(product.id);products.push(product);
        for(const businessId of product.businessIds)if(!ids.has(businessId))throw new Error('Product refers to a missing business: '+businessId);
      }
      for(const productId of productReferences)if(!additionalIds.has(productId))throw new Error('Business refers to a missing product: '+productId);
      for(const raw of strictJsonl(join(input,'articles-clean.jsonl'))){
        const article=projectNews(raw);if(ids.has(article.id)||additionalIds.has(article.id))throw new Error('Duplicate news identity');
        additionalIds.add(article.id);news.push(article);
      }
      for(const raw of strictJsonl(join(input,'relations.jsonl'))){
        const relation=projectRelation(raw);
        if(!ids.has(relation.fromId)&&!additionalIds.has(relation.fromId))throw new Error('Relationship has unknown source object');
        if(relation.toId&&!ids.has(relation.toId)&&!additionalIds.has(relation.toId))throw new Error('Relationship has unknown target object');
        relations.push(relation);
      }
    }
    const files={};
    function recordFile(name,value){writeGzip(join(work,name),value);files[name]={bytes:statSync(join(work,name)).size};}
    catalog.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN')||a.id.localeCompare(b.id));
    recordFile('catalog.json.gz',catalog);recordFile('products.json.gz',products);recordFile('news.json.gz',news);recordFile('relations.json.gz',relations);
    for(const shard of [...bucketWriters.keys()].sort()){
      const details={};for(const detail of strictJsonl(join(buckets,shard+'.jsonl')))details[detail.id]=detail;
      recordFile('merchants/'+shard+'.json.gz',details);
    }
    rmSync(buckets,{recursive:true,force:true});
    for(const original of inputs){const current=snapshot(join(input,original.file));if(JSON.stringify(original)!==JSON.stringify(current))throw new Error('Frozen input changed during build: '+original.file);}
    const manifest={schemaVersion:1,kind,generatedAt:new Date().toISOString(),asOf,
      counts:{merchants:catalog.length,products:products.length,news:news.length,relations:relations.length},
      inputMerchants,excludedPrivate,excludedNameQuality,articleCount:catalog.length,reviewStatus:'not_human_reviewed',
      provinces:countEntries(provinces),types:countEntries(types),
      sources:[...sources].map(([id,count])=>({id,name:SOURCE_NAMES[id]??id,count})).sort((a,b)=>b.count-a.count||a.id.localeCompare(b.id)),
      inputs,files,reconciled:inputMerchants===catalog.length+excludedPrivate+excludedNameQuality,
      publication:{privateFieldsExcluded:true,sourceDescriptionsCopied:false,humanReviewCompleted:false,defaultIndexable:false}};
    writeFileSync(join(work,'manifest.json'),JSON.stringify(manifest,null,2)+'\n','utf8');
    renameSync(work,output);work=null;return manifest;
  }finally{if(work)rmSync(work,{recursive:true,force:true});}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const options={};const argv=process.argv.slice(2);
    for(let index=0;index<argv.length;index++){
      if(!['--kind','--input','--output'].includes(argv[index])||!argv[index+1]||argv[index+1].startsWith('--'))throw new Error('Usage: node build-data.mjs --kind pet|funeral --input cleaned-directory --output new-directory');
      options[argv[index].slice(2)]=argv[++index];
    }
    console.log(JSON.stringify(buildData(options),null,2));
  }catch(error){console.error(error.stack??error.message);process.exitCode=1;}
}
