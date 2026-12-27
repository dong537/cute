import {readFileSync,readdirSync,statSync,existsSync,openSync,readSync,closeSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';

const PRIVATE_KEYS=/^(?:source_records|phones?|mobile|emails?|contacts?|contact_persons?|legal_representatives?|legal_persons?|coordinates?|latitude|longitude|images?|image_urls?|description|description_text|raw_html|raw_text|local_path|source_file|provider_type)$/i;
const SENSITIVE_QUERY=/token|secret|password|email|phone|mobile|tel|contact|auth/i;
const MOBILE=/(?<!\d)(?:\+?86[-\s]?)?1[3-9](?:[-\s]?\d){9}(?!\d)/g;
const PHONE=/(?<!\d)(?:0\d{2,3}[-\s]?\d{7,8}|(?:400|800)[-\s]?\d{3}[-\s]?\d{4})(?!\d)/g;
const EMAIL=/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const LOCAL_PATH=/(?:[A-Za-z]:[\\/]|\\\\[^\\\s]+[\\])/g;
const ID=/^(pet|funeral)_[a-f0-9]{24}$/;
const NAME_QUALITY_EXCLUSION=/^(?:[?\uFFFD]|\(名称未识别\))|\?{2,}/;
const CONTENT_POLICY={skill:'seo-content',version:'2.5.0',framework:'E-E-A-T',policyRevision:'2026-11-29-v2',generationMode:'evidence_rules',humanReviewed:false};
const allowed={
  catalog:['id','name','province','city','district','type','address','categories','services','asOf','sources'],
  merchant:['id','name','province','city','district','type','addresses','categories','services','hours','scopes','registeredDates','registeredCapitals','sourceEvidence','asOf','qualityFlags','summary','article','relatedProductIds'],
  article:['title','lead','sections','reviewStatus','dataAsOf','contentPolicy','claims','checks'],section:['heading','paragraphs'],evidence:['site','url'],
  contentPolicy:Object.keys(CONTENT_POLICY),articleClaim:['label','value','sources'],articleChecks:['hasIdentity','hasTraceableFacts','hasDataDate','hasSpecificChecklist'],
  product:['id','name','businessIds','parameters','prices','sourceUrls','asOf'],news:['id','title','categories','sourceUrls','publishedAt'],
  relation:['type','fromId','toId','sourceSite','sourceUrl','matchBasis','claim','verified'],claim:['name','relation','status']
};
function digest(path){const hash=createHash('sha256');const fd=openSync(path,'r');const buffer=Buffer.allocUnsafe(1024*1024);try{let length;while((length=readSync(fd,buffer,0,buffer.length,null)))hash.update(buffer.subarray(0,length));}finally{closeSync(fd);}return hash.digest('hex');}
function fileNames(root,at=''){return readdirSync(join(root,at),{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?fileNames(root,at+entry.name+'/'):[at+entry.name]).sort();}
function stableMap(values,key='name'){return Object.fromEntries(values.map(value=>[value[key],value.count]).sort(([a],[b])=>a.localeCompare(b)));}
function counted(map,key){map.set(key,(map.get(key)??0)+1);}
function mapValue(map){return Object.fromEntries([...map].sort(([a],[b])=>a.localeCompare(b)));}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function nonempty(value){return typeof value==='string'&&Boolean(value.trim());}
function dataDate(value){return typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;}
function stringArray(value){return Array.isArray(value)&&value.every(item=>typeof item==='string');}

/** Read-only verification of the published projection; never imports the builder. */
export function verifyData({root,input,builder}={}){
  root=resolve(root);const errors=[];const findings=[];const files=[];const inputHashes=[];
  let stringCount=0;let merchantCount=0;let articleCount=0;let evidenceCount=0;let latestAsOf='';
  const findingCounts={};const addError=message=>{if(errors.length<100)errors.push(message);};
  function finding(kind,path){findingCounts[kind]=(findingCounts[kind]??0)+1;if(findings.length<100)findings.push({kind,path});}
  function scanUrl(raw,path){
    let url;try{url=new URL(raw);}catch{finding('invalid_url',path);return;}
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||!url.hostname.includes('.')||/^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(url.hostname))finding('sensitive_url',path);
    for(const [key,value]of url.searchParams){
      if(SENSITIVE_QUERY.test(key)||EMAIL.test(value)||(MOBILE.test(value)&&!/(?:^|_)(?:id|code|sku|model|number)$|^(?:id|gs|page|catid|areaid)$/i.test(key)))finding('sensitive_url',path);
      EMAIL.lastIndex=MOBILE.lastIndex=0;
    }
    if(SENSITIVE_QUERY.test(url.hash)&&url.hash.includes('='))finding('sensitive_url',path);
  }
  function scan(value,path,key=''){
    if(typeof value==='string'){
      stringCount++;const normalized=value.normalize('NFKC');
      const urls=normalized.match(/https?:\/\/[^\s<>"']+/g)??[];for(const url of urls)scanUrl(url,path);
      if(/(?:^|\.)(?:id|fromId|toId|businessIds|relatedProductIds|sha256|asOf|dataAsOf|generatedAt|mtime|publishedAt)(?:\[\d+\])?$/.test(path))return;
      const text=normalized.replace(/https?:\/\/[^\s<>"']+/g,'');
      if(EMAIL.test(text))finding('email',path);EMAIL.lastIndex=0;
      if(MOBILE.test(text)||PHONE.test(text)||/(?:电话|手机|联系电话|tel|phone)\s*[:：]?\s*\d[\d\s-]{6,}/i.test(text))finding('phone',path);MOBILE.lastIndex=PHONE.lastIndex=0;
      if(LOCAL_PATH.test(text))finding('local_path',path);LOCAL_PATH.lastIndex=0;
      return;
    }
    if(Array.isArray(value)){value.forEach((item,index)=>scan(item,`${path}[${index}]`,key));return;}
    if(value&&typeof value==='object')for(const [field,item]of Object.entries(value)){if(PRIVATE_KEYS.test(field))finding('private_key',`${path}.${field}`);scan(item,`${path}.${field}`,field);}
  }
  function shape(value,type,path){
    if(!value||typeof value!=='object'||Array.isArray(value)){addError(`invalid ${type} object: ${path}`);return false;}
    for(const key of Object.keys(value))if(!allowed[type].includes(key))addError(`unexpected ${type} field: ${path}.${key}`);
    for(const key of allowed[type])if(!(key in value))addError(`missing ${type} field: ${path}.${key}`);
    return true;
  }
  function readJson(name){try{return JSON.parse(name.endsWith('.gz')?gunzipSync(readFileSync(join(root,name))).toString('utf8'):readFileSync(join(root,name),'utf8'));}catch(error){addError(`unreadable ${name}: ${error.message}`);return null;}}
  function evidenceKey(value,path){
    if(!shape(value,'evidence',path))return null;
    if(!nonempty(value.site)||!/^[a-z0-9_-]{1,40}$/.test(value.site)||!nonempty(value.url)||!URL.canParse(value.url)||!/^https?:\/\//.test(value.url)){addError(`invalid source evidence: ${path}`);return null;}
    return value.site+'\t'+value.url;
  }
  function verifyArticle(item,key,kind,sourceKeys){
    const article=item.article;const path=`merchants.${key}.article`;
    if(!shape(article,'article',path))return false;
    if(article.reviewStatus!=='not_human_reviewed'||article.dataAsOf!==item.asOf||!nonempty(article.title)||!nonempty(article.lead)||!article.title.includes(item.name))addError(`invalid article/review markers: ${key}`);
    if(article.dataAsOf!==''&&!dataDate(article.dataAsOf))addError(`invalid article data date: ${key}`);
    const sections=Array.isArray(article.sections)?article.sections:[];
    if(!Array.isArray(article.sections)||!sections.length)addError(`invalid article sections: ${key}`);
    for(const [index,section]of sections.entries()){
      if(!shape(section,'section',`${path}.sections[${index}]`))continue;
      if(!nonempty(section.heading)||!Array.isArray(section.paragraphs)||!section.paragraphs.length||section.paragraphs.some(p=>!nonempty(p)))addError(`invalid article section: ${key}`);
    }
    if(shape(article.contentPolicy,'contentPolicy',path+'.contentPolicy'))
      for(const [field,value]of Object.entries(CONTENT_POLICY))if(article.contentPolicy[field]!==value)addError(`invalid article content policy ${field}: ${key}`);
    const claimValues={
      '机构或商家名称':[item.name],
      '来源地区':[[...new Set([item.province,item.city,item.district].filter(Boolean))].join(' · ')],
      '地址':item.addresses,'分类':item.categories,'服务标签':item.services,'营业时间':item.hours,
      '经营范围':item.scopes,'登记日期':item.registeredDates,'注册资本':item.registeredCapitals
    };
    const claims=Array.isArray(article.claims)?article.claims:[];
    if(!Array.isArray(article.claims))addError(`invalid article claims: ${key}`);
    let traceableFacts=false;
    for(const [index,claim]of claims.entries()){
      const claimPath=`${path}.claims[${index}]`;
      if(!shape(claim,'articleClaim',claimPath))continue;
      const label=typeof claim.label==='string'?claim.label.replace(/（节选）$/,''):'';
      if(!nonempty(claim.label)||!nonempty(claim.value)||!Array.isArray(claimValues[label])||!claimValues[label].includes(claim.value))addError(`article claim does not match merchant facts: ${claimPath}`);
      if(!Array.isArray(claim.sources)){addError(`invalid article claim sources: ${claimPath}`);continue;}
      for(const [sourceIndex,source]of claim.sources.entries()){
        const sourceKey=evidenceKey(source,`${claimPath}.sources[${sourceIndex}]`);
        if(!sourceKey||!sourceKeys.has(sourceKey))addError(`article claim source missing from merchant evidence: ${claimPath}`);
        else traceableFacts=true;
      }
    }
    if(!claims.some(claim=>claim?.label==='机构或商家名称'&&claim.value===item.name))addError(`article identity claim is missing: ${key}`);
    const checklist=sections.find(section=>section?.heading==='联系前核对事项');
    const hasChecklist=Array.isArray(checklist?.paragraphs)&&checklist.paragraphs.length>0&&checklist.paragraphs.every(nonempty);
    if(!hasChecklist)addError(`article contact checklist is missing: ${key}`);
    const scope=[item.scopes,item.categories,item.services].flatMap(values=>Array.isArray(values)?values:[]).join(' ');
    const specific=kind==='pet'?['宠物医院','宠物寄养','宠物店铺','宠物善终'].includes(item.type)
      :item.type!=='殡葬商家'||/殡葬用品|用品销售|墓碑|墓石|骨灰盒|寿衣|石材|祭祀用品|殡仪用品|殡葬服务|礼仪|殡仪|安葬|海葬|墓园服务/.test(scope);
    const expectedChecks={hasIdentity:Boolean(ID.test(item.id)&&nonempty(item.name)),hasTraceableFacts:traceableFacts,hasDataDate:dataDate(item.asOf),hasSpecificChecklist:hasChecklist&&specific};
    if(shape(article.checks,'articleChecks',path+'.checks'))
      for(const [field,value]of Object.entries(expectedChecks))if(typeof article.checks[field]!=='boolean'||article.checks[field]!==value)addError(`article check ${field} does not match evidence: ${key}`);
    return true;
  }
  const manifest=readJson('manifest.json');
  if(!manifest)return {ok:false,errors,findings,files,inputHashes};
  if(manifest.schemaVersion!==1||!['pet','funeral'].includes(manifest.kind))addError('unsupported manifest schema/kind');
  if(manifest.reviewStatus!=='not_human_reviewed'||manifest.publication?.humanReviewCompleted!==false||manifest.publication?.defaultIndexable!==false||manifest.publication?.privateFieldsExcluded!==true||manifest.publication?.sourceDescriptionsCopied!==false)addError('publication review/safety markers are incorrect');
  scan(manifest,'manifest');
  const expectedFiles=Object.keys(manifest.files??{}).sort();
  const actualFiles=fileNames(root).filter(name=>name!=='manifest.json');
  if(!same(expectedFiles,actualFiles))addError('manifest file inventory differs from actual files');
  for(const name of expectedFiles){
    if(name.includes('..')||name.startsWith('/')||name.includes('\\')){addError('unsafe manifest filename');continue;}
    const path=join(root,name);if(!existsSync(path)){addError(`missing file: ${name}`);continue;}
    const bytes=statSync(path).size;if(bytes!==manifest.files[name].bytes)addError(`file bytes mismatch: ${name}`);
    const sha256=digest(path);if(manifest.files[name].sha256&&manifest.files[name].sha256!==sha256)addError(`file hash mismatch: ${name}`);files.push({file:name,bytes,sha256});
  }
  if(input){for(const entry of manifest.inputs??[]){
    if(entry.file!==entry.file.split(/[\\/]/).at(-1)){addError('unsafe input filename');continue;}
    const path=join(resolve(input),entry.file);if(!existsSync(path)){addError(`missing input: ${entry.file}`);continue;}
    const info=statSync(path);const sha256=digest(path);inputHashes.push({file:entry.file,bytes:info.size,sha256,matched:sha256===entry.sha256&&info.size===entry.bytes});
    if(sha256!==entry.sha256||info.size!==entry.bytes)addError(`input hash/bytes mismatch: ${entry.file}`);
  }}
  let builderModifiedAt=null;
  if(builder){builderModifiedAt=statSync(resolve(builder)).mtime.toISOString();if(Date.parse(manifest.generatedAt)<Date.parse(builderModifiedAt))addError('snapshot predates current builder; rebuild required');}
  const catalog=readJson('catalog.json.gz')??[];const catalogById=new Map();
  if(!Array.isArray(catalog)){addError('catalog is not an array');return {ok:false,errors,findings,files,inputHashes};}
  for(const item of catalog){if(!shape(item,'catalog',`catalog.${item?.id}`))continue;if(!ID.test(item.id)||!item.id.startsWith(manifest.kind+'_'))addError('invalid catalog industry ID');if(typeof item.name==='string'&&NAME_QUALITY_EXCLUSION.test(item.name))addError(`name requires quality review: ${item.id}`);if(!stringArray(item.services))addError(`invalid catalog services: ${item.id}`);if(catalogById.has(item.id))addError('duplicate catalog ID');catalogById.set(item.id,item);scan(item,`catalog.${item.id}`);}
  const ids=new Set();const provinces=new Map();const types=new Map();const sources=new Map();const productReferences=[];
  for(const name of expectedFiles.filter(name=>/^merchants\/[a-f0-9]{2}\.json\.gz$/.test(name))){
    const shard=readJson(name);if(!shard||Array.isArray(shard)){addError(`invalid merchant shard: ${name}`);continue;}
    for(const [key,item]of Object.entries(shard)){
      merchantCount++;if(!shape(item,'merchant',name+'.'+key))continue;
      if(key!==item.id||!ID.test(key)||!key.startsWith(manifest.kind+'_'))addError(`invalid detail identity: ${name}`);
      if(!name.endsWith(key.slice(-2)+'.json.gz'))addError(`wrong merchant shard: ${key}`);
      if(ids.has(key))addError(`duplicate detail identity: ${key}`);ids.add(key);
      const row=catalogById.get(key);if(!row)addError(`detail has no catalog entry: ${key}`);
      else{
        for(const field of ['id','name','province','city','district','type','categories','services','asOf'])if(!same(row[field],item[field]))addError(`catalog/detail ${field} mismatch: ${key}`);
        if(row.address!==(item.addresses?.[0]??''))addError(`catalog/detail address mismatch: ${key}`);
        if(!same(row.sources,[...new Set((item.sourceEvidence??[]).map(e=>e.site))]))addError(`catalog/detail sources mismatch: ${key}`);
      }
      if(!stringArray(item.services))addError(`invalid merchant services: ${key}`);
      counted(provinces,item.province||'地区未提供');counted(types,item.type);
      for(const site of new Set((item.sourceEvidence??[]).map(e=>e.site)))counted(sources,site);
      const sourceKeys=new Set();
      for(const [index,evidence]of (item.sourceEvidence??[]).entries()){const sourceKey=evidenceKey(evidence,`merchants.${key}.sourceEvidence[${index}]`);if(sourceKey)sourceKeys.add(sourceKey);evidenceCount++;}
      if(item.asOf>latestAsOf)latestAsOf=item.asOf;
      if(verifyArticle(item,key,manifest.kind,sourceKeys))articleCount++;
      for(const productId of item.relatedProductIds??[])productReferences.push([key,productId]);
      scan(item,`merchants.${key}`);
    }
  }
  for(const key of catalogById.keys())if(!ids.has(key))addError(`catalog entry has no detail/article: ${key}`);
  const products=readJson('products.json.gz')??[];const news=readJson('news.json.gz')??[];const relations=readJson('relations.json.gz')??[];const productIds=new Set();const allIds=new Set(ids);
  for(const [type,items]of [['product',products],['news',news]]){
    if(!Array.isArray(items)){addError(`${type} is not an array`);continue;}
    for(const item of items){shape(item,type,`${type}.${item?.id}`);if(!ID.test(item.id)||!item.id.startsWith(manifest.kind+'_')||allIds.has(item.id))addError(`invalid/duplicate ${type} identity`);allIds.add(item.id);if(type==='product'){productIds.add(item.id);for(const businessId of item.businessIds??[])if(!ids.has(businessId))addError(`missing product supplier: ${item.id}`);}scan(item,`${type}.${item.id}`);}
  }
  for(const [businessId,productId]of productReferences)if(!productIds.has(productId))addError(`missing related product: ${businessId}`);
  for(const [index,item]of relations.entries()){
    shape(item,'relation',`relations[${index}]`);if(item.claim)shape(item.claim,'claim',`relations[${index}].claim`);
    if(!['product_supplier','source_claimed_company_relationship'].includes(item.type)||item.verified!==false||!allIds.has(item.fromId)||(item.toId&&!allIds.has(item.toId)))addError(`invalid relationship: ${index}`);
    scan(item,`relations[${index}]`);
  }
  const counts={merchants:merchantCount,articles:articleCount,products:products.length,news:news.length,relations:relations.length,catalog:catalog.length,evidence:evidenceCount,shards:expectedFiles.filter(name=>name.startsWith('merchants/')).length};
  for(const key of ['merchants','products','news','relations'])if(counts[key]!==manifest.counts?.[key])addError(`manifest ${key} count mismatch`);
  const exclusionsAreValid=[manifest.excludedPrivate,manifest.excludedNameQuality].every(value=>Number.isSafeInteger(value)&&value>=0);
  if(merchantCount!==catalog.length||articleCount!==manifest.articleCount||!exclusionsAreValid||manifest.inputMerchants!==merchantCount+manifest.excludedPrivate+manifest.excludedNameQuality||manifest.reconciled!==true)addError('merchant/article/input totals do not reconcile');
  if(!same(stableMap(manifest.provinces??[]),mapValue(provinces)))addError('province count mismatch');
  if(!same(stableMap(manifest.types??[]),mapValue(types)))addError('type count mismatch');
  if(!same(stableMap(manifest.sources??[],'id'),mapValue(sources)))addError('source count mismatch');
  if(latestAsOf!==manifest.asOf)addError('manifest asOf differs from latest source snapshot');
  if(Object.values(findingCounts).some(count=>count>0))addError('public content contains findings requiring review');
  const outputFingerprint=createHash('sha256').update(files.map(file=>`${file.file}\t${file.bytes}\t${file.sha256}\n`).join('')).digest('hex');
  return {ok:!errors.length,kind:manifest.kind,generatedAt:manifest.generatedAt,builderModifiedAt,counts,scannedStrings:stringCount,findingCounts,findings,errors,inputHashes,files,outputFingerprint};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{const options={};for(let index=2;index<process.argv.length;index+=2){const key=process.argv[index];if(!['--root','--input','--builder'].includes(key)||!process.argv[index+1])throw new Error('Usage: node verify-data.mjs --root published-directory [--input cleaned-directory] [--builder builder-file]');options[key.slice(2)]=process.argv[index+1];}if(!options.root)throw new Error('--root is required');const result=verifyData(options);console.log(JSON.stringify(result,null,2));if(!result.ok)process.exitCode=1;}catch(error){console.error(error.stack??error.message);process.exitCode=1;}
}
