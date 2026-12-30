import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { cache } from 'react';
import type { CatalogItem, Merchant, Manifest, News, Product } from './types';
import { filterCatalog,validMerchantId,type SearchQuery } from './search';
import { siteConfig } from './site-config';

const root=join(process.cwd(),'data','published');
export const getConfig=()=>siteConfig;
async function readJson<T>(name:string):Promise<T> {
  const bytes=await readFile(join(root,name));
  return JSON.parse(name.endsWith('.gz')?gunzipSync(bytes).toString('utf8'):bytes.toString('utf8')) as T;
}
export const getManifest=cache(async()=>{
  const value=await readJson<Manifest>('manifest.json');
  if(value.kind!==siteConfig.kind||!Number.isSafeInteger(value.counts.merchants))throw new Error('Published data manifest does not match this site');
  return value;
});
let catalogPromise:Promise<{rows:CatalogItem[];ids:Set<string>}>|undefined;
function getCatalogIndex(){return catalogPromise??=readJson<CatalogItem[]>('catalog.json.gz').then(async rows=>{
  const manifest=await getManifest();
  if(rows.length!==manifest.counts.merchants)throw new Error('Published catalog count mismatch');
  return {rows,ids:new Set(rows.map(row=>row.id))};
}).catch(error=>{catalogPromise=undefined;throw error;});}
export async function getCatalog(){return (await getCatalogIndex()).rows;}
export async function searchMerchants(input:SearchQuery={}) {return filterCatalog(await getCatalog(),input);}
const shards=new Map<string,Promise<Record<string,Merchant>>>();
export const getMerchant=cache(async (id:string):Promise<Merchant|null>=>{
  if(!validMerchantId(id))return null;
  if(!(await getCatalogIndex()).ids.has(id))return null;
  const key=id.slice(-2);
  if(!shards.has(key)) {
    if(shards.size>=8)shards.delete(shards.keys().next().value!);
    shards.set(key,readJson<Record<string,Merchant>>('merchants/'+key+'.json.gz').catch(error=>{shards.delete(key);throw error;}));
  }
  const row=(await shards.get(key)!)[id];
  return row??null;
});
export const getProducts=cache(()=>readJson<Product[]>('products.json.gz'));
export const getNews=cache(()=>readJson<News[]>('news.json.gz'));
