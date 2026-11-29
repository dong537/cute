import type { CatalogItem } from './types';
export interface SearchQuery {q?:string;province?:string;type?:string;page?:string|number}
export const validMerchantId=(id:string)=>/^(?:pet|funeral)_[a-f0-9]{24}$/.test(id);
const normalize=(text:string)=>text.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/\s+/g,' ').trim();
export function filterCatalog(catalog:CatalogItem[], input:SearchQuery={}) {
  const q=normalize(String(input.q??'').slice(0,100));
  const province=String(input.province??'').slice(0,30);
  const type=String(input.type??'').slice(0,40);
  const value=Number(input.page??1);
  const requestedPage=Number.isSafeInteger(value)&&value>0?value:1;
  const terms=q.split(' ').filter(Boolean);
  const filtered=catalog.filter(row=> (!province||(row.province||'地区未提供')===province)&&(!type||row.type===type)
    &&(!terms.length||terms.every(term=>normalize([row.name,row.province,row.city,row.district,row.type,row.address,...row.categories,...row.services].join(' ')).includes(term))));
  const pages=Math.max(1,Math.ceil(filtered.length/20));
  const page=Math.min(requestedPage,pages);
  return {items:filtered.slice((page-1)*20,page*20),total:filtered.length,page,pages,query:{q,province,type}};
}
