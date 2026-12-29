import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { buildData, projectMerchant } from '../build-data.mjs';

const id=(kind,n)=>kind+'_'+String(n).padStart(24,'0');
const evidence=value=>({value,source_site:'achong',source_url:'https://achong.net/hospital/3'});
function merchant(extra={}) {
  return {record_id:id('pet',1),name:'示例宠物医院',isolated:false,addresses:[evidence('示例路1号')],
    regions:[{province:'四川省',city:'成都市',district:'锦江区'}],categories:[evidence('医院')],services:[],hours:[evidence('09:00-18:00')],
    descriptions:[evidence('不应转载的介绍全文')],phones:[evidence('13800138000')],facts:[],source_sites:['achong'],
    source_urls:['https://achong.net/hospital/3'],collected_at:['2026-11-25T01:02:03Z'],source_records:[{legal_representative:'某个人',email:'person@example.com'}],...extra};
}
const compressed=path=>JSON.parse(gunzipSync(readFileSync(path)).toString('utf8'));

test('projects evidence-backed merchant facts and a candid article without private raw fields',()=>{
  const result=projectMerchant(merchant(),'pet');
  assert.equal(result.id,id('pet',1));assert.equal(result.type,'宠物医院');
  assert.equal(result.article.reviewStatus,'not_human_reviewed');
  assert.equal(result.article.dataAsOf,'2026-11-25T01:02:03.000Z');
  assert.equal(result.sourceEvidence[0].url,'https://achong.net/hospital/3');
  const text=JSON.stringify(result);
  for(const privateValue of ['不应转载的介绍全文','13800138000','person@example.com','某个人','source_records','photos'])assert.equal(text.includes(privateValue),false);
  assert.ok(result.article.sections.some(section=>section.heading.includes('资料')));
  assert.ok(result.summary.includes('示例路1号'));
  assert.equal(projectMerchant(merchant({isolated:true}),'pet'),null);
});

test('removes embedded contacts and unsafe URLs without inventing missing services or time',()=>{
  const result=projectMerchant(merchant({name:'照护站13800138000',addresses:[evidence('人民路1号 电话：028-12345678 邮箱：person@example.com')],
    categories:[],services:[],hours:[],source_urls:['file:///C:/private','javascript:alert(1)','https://example.com/?token=secret','https://achong.net/hospital/3'],collected_at:[]}), 'pet');
  const text=JSON.stringify(result);
  for(const privateValue of ['13800138000','028-12345678','person@example.com','file:','javascript:','token='])assert.equal(text.includes(privateValue),false);
  assert.equal(result.asOf,'');assert.deepEqual(result.services,[]);assert.deepEqual(result.hours,[]);
  assert.equal(result.sourceEvidence.length,1);
});

test('removes labeled local phone numbers and contact-bearing source URL values',()=>{
  const result=projectMerchant(merchant({addresses:[evidence('商业街3号 联系电话：12345678')],
    source_urls:['https://example.com/?ref=13800138000','https://example.com/#phone=12345678']}),'pet');
  const text=JSON.stringify(result);
  assert.equal(text.includes('12345678'),false);
  assert.equal(text.includes('13800138000'),false);
});

test('isolates leading corruption markers and fallback names while preserving embedded question marks',()=>{
  const excludedNames=['?虎宠物(南玫二期店)','?U Station 光有宠物·加油站','(名称未识别)成华区免疫点','�名称损坏'];
  const repeatedQuestionMarks=['初??沫沫面包店','I??PET宠物酒店','动物农场 ????(龙茗店)','木木月宠物工作室??CFA猫舍'];
  for(const name of excludedNames)assert.equal(projectMerchant(merchant({name}),'pet'),null,name);
  for(const name of repeatedQuestionMarks)assert.equal(projectMerchant(merchant({name}),'pet'),null,name);
  assert.equal(projectMerchant(merchant({name:'优宠门店?宠物用品'}),'pet').name,'优宠门店?宠物用品');
});

test('builds the full pet catalog, stable detail shards, source counts and immutable input receipt',()=>{
  const root=mkdtempSync(join(tmpdir(),'site-pet-data-'));
  try{
    const input=join(root,'cleaned');mkdirSync(input);const output=join(root,'published');
    const raw=[merchant({services:[evidence('寄养')]}),merchant({record_id:id('pet',2),name:'另一家宠物店',isolated:true})].map(JSON.stringify).join('\n')+'\n';
    writeFileSync(join(input,'merchants-clean.jsonl'),raw);
    const result=buildData({kind:'pet',input,output});
    assert.equal(result.counts.merchants,1);assert.equal(result.excludedPrivate,1);
    assert.equal(result.sources[0].count,1);assert.equal(result.provinces[0].name,'四川省');
    assert.equal(compressed(join(output,'catalog.json.gz')).length,1);
    assert.deepEqual(compressed(join(output,'catalog.json.gz'))[0].services,['寄养']);
    const shard=compressed(join(output,'merchants','01.json.gz'));
    assert.equal(shard[id('pet',1)].name,'示例宠物医院');
    assert.equal(readFileSync(join(input,'merchants-clean.jsonl'),'utf8'),raw);
    assert.equal(result.inputs[0].file,'merchants-clean.jsonl');assert.match(result.inputs[0].sha256,/^[a-f0-9]{64}$/);
    assert.throws(()=>buildData({kind:'pet',input,output}),/exists/);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('separately counts name-quality exclusions and reconciles input records',()=>{
  const root=mkdtempSync(join(tmpdir(),'site-pet-name-quality-'));
  try{
    const input=join(root,'cleaned');mkdirSync(input);const output=join(root,'published');
    const rows=[merchant(),merchant({record_id:id('pet',2),name:'?虎宠物(南玫二期店)'}),
      merchant({record_id:id('pet',3),name:'(名称未识别)成华区免疫点'}),
      merchant({record_id:id('pet',4),name:'优宠门店?宠物用品'}),
      merchant({record_id:id('pet',5),name:'初??沫沫面包店'}),
      merchant({record_id:id('pet',6),name:'木木月宠物工作室??CFA猫舍'}),
      merchant({record_id:id('pet',7),isolated:true})];
    writeFileSync(join(input,'merchants-clean.jsonl'),rows.map(JSON.stringify).join('\n')+'\n');
    const result=buildData({kind:'pet',input,output});
    assert.equal(result.inputMerchants,7);assert.equal(result.counts.merchants,2);
    assert.equal(result.excludedPrivate,1);assert.equal(result.excludedNameQuality,4);assert.equal(result.reconciled,true);
    assert.deepEqual(compressed(join(output,'catalog.json.gz')).map(row=>row.name).sort(),['示例宠物医院','优宠门店?宠物用品'].sort());
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('funeral products, news and all explicit relationships remain separate and omit copied bodies',()=>{
  const root=mkdtempSync(join(tmpdir(),'site-funeral-data-'));
  try{
    const input=join(root,'cleaned');mkdirSync(input);const output=join(root,'published');
    const business=merchant({record_id:id('funeral',1),record_type:'facility',name:'示例陵园',facility_types:[evidence('陵园')],related_product_ids:[id('funeral',2)],business_scopes:[evidence('殡葬用品销售')],registered_dates:[evidence('2020-01-02')],registered_capitals:[evidence('10万')]});
    const product=merchant({record_id:id('funeral',2),record_type:'product',name:'石材纪念产品',related_business_ids:[business.record_id],prices:[evidence('面议')],source_records:[{public_fields:{parameters:{材质:'石材',联系邮箱:'person@example.com',电话:'13800138000'}}}]});
    const news=merchant({record_id:id('funeral',3),record_type:'article',name:'行业展览信息',source_records:[{published_at:'2026-11-01',description:'招聘人员姓名全文'}]});
    const relation={relation_type:'product_supplier',from_id:product.record_id,to_id:business.record_id,source_site:'cnbzfw',source_url:'https://www.cnbzfw.com/product/?id=2',verified:false,private:'contact'};
    for(const [file,rows]of Object.entries({'businesses-clean.jsonl':[business],'products-clean.jsonl':[product],'articles-clean.jsonl':[news],'relations.jsonl':[relation]}))writeFileSync(join(input,file),rows.map(JSON.stringify).join('\n')+'\n');
    const result=buildData({kind:'funeral',input,output});assert.deepEqual(result.counts,{merchants:1,products:1,news:1,relations:1});
    const p=compressed(join(output,'products.json.gz'))[0];assert.equal(p.parameters.材质,'石材');assert.deepEqual(p.businessIds,[business.record_id]);
    const all=[p,compressed(join(output,'news.json.gz')),compressed(join(output,'relations.json.gz'))];
    for(const value of ['13800138000','person@example.com','招聘人员姓名全文','"private"'])assert.equal(JSON.stringify(all).includes(value),false);
    assert.equal(compressed(join(output,'news.json.gz'))[0].publishedAt,'2026-11-01');
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('rejects corrupt or incomplete input and duplicate identities without publishing partial output',()=>{
  for(const data of [JSON.stringify(merchant())+'\n{broken}\n',JSON.stringify(merchant())+'\n{"unfinished":',JSON.stringify(merchant())+'\n'+JSON.stringify(merchant())+'\n']){
    const root=mkdtempSync(join(tmpdir(),'site-bad-data-'));
    try{const input=join(root,'cleaned');mkdirSync(input);const output=join(root,'published');writeFileSync(join(input,'merchants-clean.jsonl'),data);
      assert.throws(()=>buildData({kind:'pet',input,output}),/Invalid JSONL|Incomplete JSONL|Duplicate/);
      assert.equal(readdirSync(root).includes('published'),false);
      assert.equal(readdirSync(root).some(name=>name.includes('-tmp-')),false);
    }finally{rmSync(root,{recursive:true,force:true});}
  }
});

test('applies the recorded seo-content policy and candid Who/How/Why to every article',()=>{
  const article=projectMerchant(merchant(),'pet').article;
  assert.deepEqual(article.contentPolicy,{skill:'seo-content',version:'2.5.0',framework:'E-E-A-T',policyRevision:'2026-11-29-v2',generationMode:'evidence_rules',humanReviewed:false});
  assert.deepEqual(article.checks,{hasIdentity:true,hasTraceableFacts:true,hasDataDate:true,hasSpecificChecklist:true});
  assert.match(article.lead,/资料整理流程/);assert.match(article.lead,/所列来源自动整理/);assert.match(article.lead,/联系前核对/);assert.match(article.lead,/尚未人工审核/);
  assert.equal(article.reviewStatus,'not_human_reviewed');
});

test('ties each claim only to its own matching evidence instead of the merchant source list',()=>{
  const addressA={value:'甲路1号',source_site:'achong',source_url:'https://achong.net/a'};
  const addressB={value:'乙路2号',source_site:'uchongs',source_url:'https://www.uchongs.com/shop/b'};
  const result=projectMerchant(merchant({addresses:[addressA,addressB],hours:['09:00-17:00'],source_urls:['https://achong.net/unrelated'],
    source_records:[{name:'示例宠物医院',source_site:'achong',source_url:'https://achong.net/identity'}],
    facts:[{label:'经营范围',value:'宠物用品销售',source_site:'uchongs',source_url:'https://www.uchongs.com/shop/scope'}]}),'pet');
  const claims=result.article.claims;
  assert.deepEqual(claims.find(claim=>claim.label==='机构或商家名称').sources,[{site:'achong',url:'https://achong.net/identity'}]);
  assert.deepEqual(claims.find(claim=>claim.value==='甲路1号').sources,[{site:'achong',url:'https://achong.net/a'}]);
  assert.deepEqual(claims.find(claim=>claim.value==='乙路2号').sources,[{site:'uchongs',url:'https://www.uchongs.com/shop/b'}]);
  assert.deepEqual(claims.find(claim=>claim.value==='09:00-17:00').sources,[]);
  assert.deepEqual(claims.find(claim=>claim.value==='宠物用品销售').sources,[{site:'uchongs',url:'https://www.uchongs.com/shop/scope'}]);
  assert.equal(JSON.stringify(claims).includes('/unrelated'),false);
});

test('reports absent field evidence, date and specific service honestly and filters claim values and URLs',()=>{
  const result=projectMerchant(merchant({name:'资料中的店名',addresses:[{value:'示例街1号 电话：13800138000',source_site:'achong',source_url:'https://example.com/?token=private'}],categories:[],services:[],hours:[],facts:[],source_records:[],collected_at:[],source_urls:['https://achong.net/general']}),'pet');
  assert.deepEqual(result.article.checks,{hasIdentity:true,hasTraceableFacts:false,hasDataDate:false,hasSpecificChecklist:false});
  assert.ok(result.article.claims.length>=2);assert.ok(result.article.claims.every(claim=>claim.sources.length===0));
  const text=JSON.stringify(result.article.claims);assert.equal(text.includes('13800138000'),false);assert.equal(text.includes('token='),false);
  assert.ok(result.article.sections.some(section=>section.heading==='联系前核对事项'));
});

test('uses the appropriate contact checklist for each supported merchant or institution type',()=>{
  const cases=[
    ['pet',{categories:[evidence('医院')]},/接诊/],
    ['pet',{categories:[evidence('寄养')]},/入住|照护/],
    ['pet',{categories:[evidence('美容用品')]},/洗护|零售/],
    ['pet',{categories:[evidence('宠物善终')]},/交接记录|接运/],
    ['funeral',{record_id:id('funeral',1),record_type:'facility',facility_types:[evidence('陵园')]},/运营主体|承办项目/],
    ['funeral',{record_id:id('funeral',1),record_type:'merchant',business_scopes:[evidence('殡葬用品销售')]},/材质|起订量/],
    ['funeral',{record_id:id('funeral',1),record_type:'merchant',business_scopes:[evidence('殡葬礼仪服务')]},/履约地点|承接项目/]
  ];
  for(const [kind,extra,expected]of cases){const article=projectMerchant(merchant(extra),kind).article;const section=article.sections.find(item=>item.heading==='联系前核对事项');assert.ok(section);assert.match(section.paragraphs.join(' '),expected);assert.equal(article.checks.hasSpecificChecklist,true);assert.doesNotMatch(section.paragraphs.join(' '),/已认证|资质齐全|保证|用药|治疗方案/);}
});

test('facility classification accepts institution kinds without upgrading approval claims',()=>{
  for(const value of ['民政局审批','合法经营性公墓','省民政厅审批合法经营性公墓']){
    const raw=merchant({record_id:id('funeral',1),record_type:'facility',facility_types:[evidence(value)]});const before=JSON.stringify(raw);
    assert.equal(projectMerchant(raw,'funeral').type,'殡葬机构');assert.equal(JSON.stringify(raw),before);
  }
  assert.equal(projectMerchant(merchant({record_id:id('funeral',1),record_type:'facility',facility_types:[evidence('民政局审批'),evidence('经营性公墓')]}),'funeral').type,'经营性公墓');
  assert.equal(projectMerchant(merchant({record_id:id('funeral',1),record_type:'facility',facility_types:[evidence('cemetery')]}),'funeral').type,'公墓');
});

test('marks truncated business scope as an excerpt and keeps claim sources in the detail source index',()=>{
  const raw=merchant({facts:[{label:'经营范围',value:'宠物用品销售；'.repeat(220),source_site:'achong',source_url:'https://achong.net/scope'}],source_records:[{name:'示例宠物医院',source_site:'achong',source_url:'https://achong.net/identity'}]});
  const result=projectMerchant(raw,'pet');const scope=result.article.claims.find(claim=>claim.label==='经营范围（节选）');
  assert.ok(scope);assert.equal(scope.value,result.scopes[0]);assert.equal(scope.value.length,1200);
  assert.ok(result.article.sections.some(section=>section.paragraphs.some(text=>text.startsWith('来源陈述的经营或业务范围节选：'))));
  for(const claim of result.article.claims)for(const source of claim.sources)assert.ok(result.sourceEvidence.some(item=>item.site===source.site&&item.url===source.url));
  assert.equal('kind' in result,false);
});

test('news links prefer evidenced original detail records and China-local dates keep their timezone',()=>{
  const root=mkdtempSync(join(tmpdir(),'site-news-data-'));
  try{
    const input=join(root,'cleaned');mkdirSync(input);const output=join(root,'published');
    const news=merchant({record_id:id('funeral',3),record_type:'article',name:'来源文章标题',source_sites:['zangli'],source_urls:['https://www.zangli.com/category-6.html','https://www.zangli.com/post/4489.html'],
      source_records:[{record_type:'article',name:'来源文章标题',page_kind:'list',source_site:'zangli',source_url:'https://www.zangli.com/category-6.html'},
        {record_type:'article',name:'来源文章标题',page_kind:'detail',record_url:'https://www.zangli.com/post/4489.html',source_site:'zangli',source_url:'https://www.zangli.com/post/4489.html',published_at:'2026-11-01 23:55:00'}]});
    for(const [file,rows]of Object.entries({'businesses-clean.jsonl':[],'products-clean.jsonl':[],'articles-clean.jsonl':[news],'relations.jsonl':[]}))writeFileSync(join(input,file),rows.map(JSON.stringify).join('\n')+(rows.length?'\n':''));
    const result=buildData({kind:'funeral',input,output});assert.equal(result.counts.news,1);
    const article=compressed(join(output,'news.json.gz'))[0];assert.equal(article.sourceUrls[0],'https://www.zangli.com/post/4489.html');assert.ok(article.sourceUrls.includes('https://www.zangli.com/category-6.html'));
    assert.equal(article.publishedAt,'2026-11-01T23:55:00+08:00');
    assert.equal(new Date(article.publishedAt).toISOString(),'2026-11-01T15:55:00.000Z');
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('news title identity removes discarded control characters without accepting a different title',()=>{
  const root=mkdtempSync(join(tmpdir(),'site-news-title-data-'));
  try{
    const input=join(root,'cleaned');mkdirSync(input);const output=join(root,'published');
    const cases=[['河北省迁安市惠民殡葬再升级','河北省迁安市\b惠民殡葬再升级'],['山东莒南惠民殡葬信息','山东莒南\b惠民殡葬信息'],['应保留标题核对','另一条资讯标题']];
    const news=cases.map(([name,rawName],index)=>merchant({record_id:id('funeral',index+1),record_type:'article',name,addresses:[],categories:[],hours:[],descriptions:[],source_sites:['zangli'],source_urls:['https://www.zangli.com/category-6.html'],
      source_records:[{record_type:'article',name:rawName,page_kind:'detail',source_site:'zangli',source_url:`https://www.zangli.com/post/${index+1}.html`}]}));
    for(const [file,rows]of Object.entries({'businesses-clean.jsonl':[],'products-clean.jsonl':[],'articles-clean.jsonl':news,'relations.jsonl':[]}))writeFileSync(join(input,file),rows.map(JSON.stringify).join('\n')+(rows.length?'\n':''));
    buildData({kind:'funeral',input,output});const articles=compressed(join(output,'news.json.gz'));
    assert.equal(articles[0].sourceUrls[0],'https://www.zangli.com/post/1.html');
    assert.equal(articles[1].sourceUrls[0],'https://www.zangli.com/post/2.html');
    assert.equal(articles[2].sourceUrls[0],'https://www.zangli.com/category-6.html');
    assert.equal(articles[2].sourceUrls.includes('https://www.zangli.com/post/3.html'),false);
  }finally{rmSync(root,{recursive:true,force:true});}
});
