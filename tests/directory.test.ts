import test from 'node:test';
import assert from 'node:assert/strict';
import { filterCatalog, validMerchantId } from '../src/lib/search';
const rows=[{id:'pet_1234567890abcdef12345678',name:'青禾宠物医院',province:'四川省',city:'成都市',district:'锦江区',type:'宠物医院',address:'锦绣路1号',categories:['医院'],services:[],asOf:'2026-11-29',sources:['achong']},
  {id:'pet_abcdef1234567890abcdef12',name:'小小宠物店',province:'上海市',city:'上海市',district:'徐汇区',type:'宠物商家',address:'天平路2号',categories:['店铺'],services:[],asOf:'2026-11-29',sources:['uchongs']}];
test('search intersects name, region and type and retains shareable query',()=>{
  const r=filterCatalog(rows,{q:'青禾',province:'四川省',type:'宠物医院'});
  assert.equal(r.total,1);assert.equal(r.items[0].name,'青禾宠物医院');assert.equal(r.query.q,'青禾');
  assert.equal(filterCatalog(rows,{q:'青禾',province:'上海市'}).total,0);
});
test('pagination is deterministic and malformed page never creates NaN offsets',()=>{
  assert.equal(filterCatalog(rows,{page:'bad'}).page,1);
  assert.equal(filterCatalog(rows,{page:'100'}).page,1);
  assert.equal(filterCatalog(rows,{page:'100'}).items.length,2);
  assert.equal(filterCatalog(rows,{q:'不存在'}).total,0);
});

test('a stale pagination link resolves to the last available page instead of a false empty state',()=>{
  const catalog=Array.from({length:21},(_,i)=>({...rows[0],id:String(i)}));
  const result=filterCatalog(catalog,{page:'999999'});
  assert.equal(result.page,2);assert.equal(result.pages,2);assert.equal(result.total,21);
  assert.equal(result.items.length,1);assert.equal(result.items[0].id,'20');
});
test('identifiers cannot escape a data shard path',()=>{
  assert.equal(validMerchantId(rows[0].id),true);
  assert.equal(validMerchantId('../manifest'),false);
  assert.equal(validMerchantId('pet_123/../../file'),false);
});
test('the unknown-region filter matches records whose province was not supplied',()=>{
  assert.equal(filterCatalog([{...rows[0],province:''}],{province:'地区未提供'}).total,1);
});

test('keyword search includes services and province even when category and name do not contain the term',()=>{
  const clinic={...rows[0],categories:[],services:['寄养','洗澡']};
  assert.equal(filterCatalog([clinic],{q:'寄养'}).total,1);
  assert.equal(filterCatalog([clinic],{q:'四川省 洗澡'}).total,1);
  assert.equal(filterCatalog([clinic],{q:'上海市 洗澡'}).total,0);
});
