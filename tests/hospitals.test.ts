import test from 'node:test';
import assert from 'node:assert/strict';
import { hospitalMeta, hospitals } from '../src/lib/hospitals';
import { getManifest } from '../src/lib/directory';
test('hospital pages and province counts use the same snapshot subset', async () => {
  const meta = await hospitalMeta();
  const count = (await getManifest()).types.find(
    (r) => r.name === '宠物医院',
  )!.count;
  assert.equal(
    meta.provinces.reduce((n, p) => n + p.count, 0),
    count,
  );
  assert.equal((await hospitals({})).total, count);
});
test('city, tags, source and institution filters intersect', async () => {
  const page = await hospitals({
    city: '北京市',
    source: '优宠网',
    tag: '24小时,急诊',
    kind: '动物医院',
    sort: 'new',
  });
  assert.ok(page.total > 0);
  page.items.forEach((r, i) => {
    assert.equal(r.city, '北京市');
    assert.equal(r.kind, '动物医院');
    assert.ok(r.sources.includes('uchongs'));
    assert.ok(r.tags.some((t) => ['24小时', '急诊'].includes(t)));
    if (i) assert.ok(page.items[i - 1].asOf >= r.asOf);
  });
});
test('invalid and empty result pages are bounded', async () => {
  const page = await hospitals({ q: '未收录的测试机构zzzz', page: '9999' });
  assert.equal(page.page, 1);
  assert.equal(page.items.length, 0);
  const last = await hospitals({ page: '9999999' });
  assert.equal(last.page, last.pages);
  assert.ok(last.items.length > 0);
});
