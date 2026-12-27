import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {fileURLToPath} from 'node:url';
import {verifyData} from '../verify-data.mjs';

const id='pet_'+ 'a'.repeat(24);
function fixture(){
  const root=mkdtempSync(join(tmpdir(),'published-audit-'));
  mkdirSync(join(root,'merchants'));
  const merchant={id,name:'示例商家',province:'浙江省',city:'杭州市',district:'',type:'宠物店铺',addresses:['示例路1号'],categories:['用品'],services:[],hours:[],scopes:[],registeredDates:[],registeredCapitals:[],sourceEvidence:[{site:'uchongs',url:'https://example.com/company?id=123'}],asOf:'2026-11-29T00:00:00.000Z',qualityFlags:[],summary:'示例商家公开资料',article:{title:'示例商家：公开资料与来源核对',lead:'来源资料',sections:[{heading:'核对事项',paragraphs:['尚未独立核验。']}],reviewStatus:'not_human_reviewed',dataAsOf:'2026-11-29T00:00:00.000Z'},relatedProductIds:[]};
  merchant.article.contentPolicy={skill:'seo-content',version:'2.5.0',framework:'E-E-A-T',policyRevision:'2026-11-29-v2',generationMode:'evidence_rules',humanReviewed:false};
  merchant.article.claims=[{label:'地址',value:merchant.addresses[0],sources:[{...merchant.sourceEvidence[0]}]},{label:'机构或商家名称',value:merchant.name,sources:[]}];
  merchant.article.sections.push({heading:'联系前核对事项',paragraphs:['到访示例路1号前，请确认经营主体与列示名称相符。']});
  merchant.article.checks={hasIdentity:true,hasTraceableFacts:true,hasDataDate:true,hasSpecificChecklist:true};
  const catalog=[{id,name:merchant.name,province:merchant.province,city:merchant.city,district:'',type:merchant.type,address:merchant.addresses[0],categories:merchant.categories,services:merchant.services,asOf:merchant.asOf,sources:['uchongs']}];
  const manifest={schemaVersion:1,kind:'pet',generatedAt:'2026-11-29T01:00:00.000Z',asOf:merchant.asOf,counts:{merchants:1,products:0,news:0,relations:0},inputMerchants:1,excludedPrivate:0,excludedNameQuality:0,articleCount:1,reviewStatus:'not_human_reviewed',provinces:[{name:'浙江省',count:1}],types:[{name:'宠物店铺',count:1}],sources:[{id:'uchongs',name:'优宠网',count:1}],inputs:[],files:{},reconciled:true,publication:{privateFieldsExcluded:true,sourceDescriptionsCopied:false,humanReviewCompleted:false,defaultIndexable:false}};
  const values={'catalog.json.gz':catalog,'merchants/aa.json.gz':{[id]:merchant},'products.json.gz':[],'news.json.gz':[],'relations.json.gz':[]};
  const save=()=>{for(const [name,value]of Object.entries(values)){const raw=gzipSync(JSON.stringify(value));writeFileSync(join(root,name),raw);manifest.files[name]={bytes:raw.length};}writeFileSync(join(root,'manifest.json'),JSON.stringify(manifest));};
  save();return {root,merchant,catalog,manifest,values,save,cleanup:()=>rmSync(root,{recursive:true,force:true})};
}
test('valid published snapshot reconciles all identities and records content hashes',()=>{
  const f=fixture();try{const result=verifyData({root:f.root});assert.equal(result.ok,true,JSON.stringify(result.errors));assert.equal(result.counts.articles,1);assert.equal(result.files.length,5);assert.match(result.outputFingerprint,/^[a-f0-9]{64}$/);}finally{f.cleanup();}
});
test('catalog/detail mismatch and incorrect shard are rejected',()=>{
  const f=fixture();try{f.catalog[0].name='另一商家';f.values['merchants/bb.json.gz']=f.values['merchants/aa.json.gz'];delete f.values['merchants/aa.json.gz'];delete f.manifest.files['merchants/aa.json.gz'];f.save();rmSync(join(f.root,'merchants/aa.json.gz'));const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(e=>e.includes('shard')));assert.ok(result.errors.some(e=>e.includes('catalog/detail')));}finally{f.cleanup();}
});
test('name-quality exclusions must reconcile and bad names cannot leak into the catalog',()=>{
  const f=fixture();try{
    f.manifest.inputMerchants=2;f.manifest.excludedNameQuality=1;f.save();
    assert.equal(verifyData({root:f.root}).ok,true);
    f.manifest.excludedNameQuality=-1;f.save();
    assert.equal(verifyData({root:f.root}).ok,false);
    f.manifest.excludedNameQuality=1;f.catalog[0].name='?坏名称';f.save();
    const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('name requires quality review')));
    f.catalog[0].name='商家??名称';f.merchant.name=f.catalog[0].name;f.merchant.article.title=f.catalog[0].name+'：公开资料与来源核对';f.merchant.article.claims[1].value=f.catalog[0].name;f.merchant.article.lead=f.catalog[0].name+'的来源资料';f.save();
    const repeatedQuestionMarkResult=verifyData({root:f.root});assert.equal(repeatedQuestionMarkResult.ok,false);assert.ok(repeatedQuestionMarkResult.errors.some(error=>error.includes('name requires quality review')));
  }finally{f.cleanup();}
});
test('private field, email, phone, local path and sensitive URL parameters fail publication audit',()=>{
  const f=fixture();try{f.merchant.phone='13812345678';f.merchant.article.lead='联系 test@example.com，电话 010-12345678，本机 C:\\Users\\tester\\private';f.merchant.sourceEvidence[0].url='https://example.com/company?token=secret';f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.findings.some(x=>x.kind==='private_key'));assert.ok(result.findings.some(x=>x.kind==='email'));assert.ok(result.findings.some(x=>x.kind==='phone'));assert.ok(result.findings.some(x=>x.kind==='local_path'));assert.ok(result.findings.some(x=>x.kind==='sensitive_url'));}finally{f.cleanup();}
});
test('ordinary model numbers and public source ID queries are not phone leaks',()=>{
  const f=fixture();try{f.merchant.services=['SMC SY5120-5LZD-01，轴承60001234'];f.catalog[0].services=f.merchant.services;f.merchant.sourceEvidence[0].url='https://example.com/company?gs=1&id=13812345678&type=detail';f.merchant.article.claims[0].sources[0].url=f.merchant.sourceEvidence[0].url;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,true,JSON.stringify(result.errors));}finally{f.cleanup();}
});
test('input hash, article totals and stale-builder metadata cannot silently pass',()=>{
  const f=fixture();const input=mkdtempSync(join(tmpdir(),'audit-input-'));
  try{writeFileSync(join(input,'source.jsonl'),'{}\n');f.manifest.inputs=[{file:'source.jsonl',bytes:3,sha256:'0'.repeat(64),mtime:'2000-01-01T00:00:00.000Z'}];f.manifest.articleCount=2;f.manifest.generatedAt='2000-01-01T00:00:00.000Z';f.save();const result=verifyData({root:f.root,input,builder:fileURLToPath(new URL('../verify-data.mjs',import.meta.url))});assert.equal(result.ok,false);assert.ok(result.errors.some(e=>e.includes('input hash')));assert.ok(result.errors.some(e=>e.includes('totals')));assert.ok(result.errors.some(e=>e.includes('rebuild required')));}finally{f.cleanup();rmSync(input,{recursive:true,force:true});}
});
test('article policy cannot claim manual review or a different content generation process',()=>{
  for(const [field,value]of [['humanReviewed',true],['generationMode','expert_review'],['version','1.0'],['policyRevision','future'],['skill','imaginary-skill'],['framework','certified']]){
    const f=fixture();try{f.merchant.article.contentPolicy[field]=value;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false,field);assert.ok(result.errors.some(error=>error.includes('content policy')),field);}finally{f.cleanup();}
  }
});
test('unknown nested article, policy, claim, source and check fields fail strict schema verification',()=>{
  for(const select of [f=>f.merchant.article,f=>f.merchant.article.contentPolicy,f=>f.merchant.article.claims[0],f=>f.merchant.article.claims[0].sources[0],f=>f.merchant.article.checks]){
    const f=fixture();try{select(f).certified=true;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('unexpected')));}finally{f.cleanup();}
  }
});
test('article claims cannot cite a URL or site absent from the merchant evidence',()=>{
  for(const change of [claim=>claim.sources[0].url='https://other.example.com/fabricated',claim=>claim.sources[0].site='unseen']){
    const f=fixture();try{change(f.merchant.article.claims[0]);f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('claim source')));}finally{f.cleanup();}
  }
});
test('empty-source facts are allowed only when traceable-facts check does not overclaim',()=>{
  const f=fixture();try{f.merchant.article.claims[0].sources=[];f.merchant.article.checks.hasTraceableFacts=false;f.save();assert.equal(verifyData({root:f.root}).ok,true);f.merchant.article.checks.hasTraceableFacts=true;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('hasTraceableFacts')));}finally{f.cleanup();}
});
test('article check flags must be boolean and agree with source, date and checklist evidence',()=>{
  for(const change of [f=>f.merchant.article.checks.hasIdentity='true',f=>f.merchant.article.checks.hasIdentity=false,f=>f.merchant.article.checks.hasTraceableFacts=false,f=>f.merchant.article.checks.hasDataDate=false,f=>f.merchant.article.sections.splice(1,1),f=>f.merchant.article.dataAsOf='not-a-date']){
    const f=fixture();try{change(f);f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('check')||error.includes('date')));}finally{f.cleanup();}
  }
});
test('missing article policy, malformed claims and malformed nested sources cannot pass or throw',()=>{
  for(const change of [f=>delete f.merchant.article.contentPolicy,f=>f.merchant.article.claims={},f=>f.merchant.article.claims[0].sources={},f=>f.merchant.article.claims[0].value='',f=>f.merchant.article.claims[0].sources=[null],f=>f.merchant.article.checks=null]){
    const f=fixture();try{change(f);f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.length>0);}finally{f.cleanup();}
  }
});
test('article facts and identity cannot be replaced with another merchant or fabricated values',()=>{
  for(const change of [f=>f.merchant.article.claims[0].value='虚构地址2号',f=>f.merchant.article.claims[0].label='认证资质',f=>f.merchant.article.claims.splice(1,1),f=>f.merchant.article.title='另一家商家的资料']){
    const f=fixture();try{change(f);f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('article')));}finally{f.cleanup();}
  }
});
test('missing source and date remain valid gaps when checks explicitly record them',()=>{
  const f=fixture();try{f.merchant.sourceEvidence=[];f.catalog[0].sources=[];f.manifest.sources=[];f.merchant.article.claims.forEach(claim=>claim.sources=[]);f.merchant.asOf='';f.merchant.article.dataAsOf='';f.catalog[0].asOf='';f.manifest.asOf='';f.merchant.article.checks.hasTraceableFacts=false;f.merchant.article.checks.hasDataDate=false;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,true,JSON.stringify(result.errors));}finally{f.cleanup();}
});
test('a generic service checklist cannot be marked as a category-specific checklist',()=>{
  const f=fixture();try{f.merchant.type='宠物服务';f.catalog[0].type='宠物服务';f.manifest.types=[{name:'宠物服务',count:1}];f.merchant.article.checks.hasSpecificChecklist=false;f.save();assert.equal(verifyData({root:f.root}).ok,true);f.merchant.article.checks.hasSpecificChecklist=true;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('hasSpecificChecklist')));}finally{f.cleanup();}
});
test('funeral facilities and explicit product or service scopes get specific checks while unknown merchants stay generic',()=>{
  for(const [type,scopes,specific]of [['公墓',[],true],['殡葬商家',['殡葬用品销售'],true],['殡葬商家',['礼仪服务'],true],['殡葬商家',[],false]]){
    const f=fixture();try{
      const funeralId='funeral_'+'a'.repeat(24);f.merchant.id=funeralId;f.merchant.type=type;f.merchant.scopes=scopes;
      f.catalog[0].id=funeralId;f.catalog[0].type=type;f.manifest.kind='funeral';f.manifest.types=[{name:type,count:1}];
      f.values['merchants/aa.json.gz']={[funeralId]:f.merchant};f.merchant.article.checks.hasSpecificChecklist=specific;f.save();
      const valid=verifyData({root:f.root});assert.equal(valid.ok,true,JSON.stringify(valid.errors));
      f.merchant.article.checks.hasSpecificChecklist=!specific;f.save();const invalid=verifyData({root:f.root});assert.equal(invalid.ok,false);assert.ok(invalid.errors.some(error=>error.includes('hasSpecificChecklist')));
    }finally{f.cleanup();}
  }
});
test('catalog service tags must exactly retain the detail service tags used in search',()=>{
  const f=fixture();try{f.merchant.services=['宠物摄影','上门照护'];f.catalog[0].services=[...f.merchant.services];f.save();assert.equal(verifyData({root:f.root}).ok,true);f.catalog[0].services=['宠物摄影'];f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('catalog/detail services mismatch')));}finally{f.cleanup();}
});
test('service tags must be string arrays even when catalog and detail share the same invalid value',()=>{
  for(const services of ['宠物摄影',[null],[123],{}]){
    const f=fixture();try{f.catalog[0].services=services;f.merchant.services=services;f.save();const result=verifyData({root:f.root});assert.equal(result.ok,false);assert.ok(result.errors.some(error=>error.includes('services')));}finally{f.cleanup();}
  }
});
