import test from 'node:test';
import assert from 'node:assert/strict';
import {
  records,
  queryRows,
  hoursStatus,
  displayHours,
} from '../src/records/data';
import { getMerchant } from '../src/lib/directory';
test('hours distinguish days, incomplete values, and explicit ranges', () => {
  assert.equal(hoursStatus(['周一至周日']), '仅列营业日');
  assert.equal(hoursStatus(['周一至周日09:00-20:0']), '时间待核对');
  assert.equal(
    displayHours(['周一至周日09:00-21:00']),
    '周一至周日 09:00-21:00',
  );
  assert.equal(displayHours([]), '');
});
test('enriched records remain tied to published source URLs', async () => {
  const { rows, extra, hours } = await records();
  assert.ok(extra > 0 && hours > 0);
  const result = queryRows(rows, { city: '成都', more: '1', times: '1' });
  assert.ok(result.items.length > 0);
  for (const x of result.items.slice(0, 3)) {
    const m = await getMerchant(x.id);
    assert.equal(x.city, '成都市');
    assert.deepEqual(x.hours, m?.hours);
    assert.ok(
      x.extras.length &&
        x.extras.every((e) =>
          m?.sourceEvidence.some(
            (link) => e.site === link.site && e.url === link.url,
          ),
        ),
    );
  }
});
test('name-only 24h mentions are excluded from confirmed time filter', async () => {
  const { byId } = await records();
  const row = byId.get('pet_d4f4bfa3f3c47c48874ec6a5')!;
  assert.equal(row.conflict, true);
  assert.equal(queryRows([row], { tag: '24小时' }).total, 0);
});

test('hospital region choices cascade from province to city and district', async () => {
  const {rows} = await records();
  const national = queryRows(rows,{});
  assert.ok(national.provinces.includes('广东省'));
  assert.ok(!national.provinces.includes('杭州市'));
  const province = queryRows(rows,{province:'广东省'});
  assert.ok(province.cities.some(([name])=>name==='深圳市'));
  assert.ok(province.items.every(x=>x.province==='广东省'));
  const city = queryRows(rows,{city:'深圳市'});
  assert.equal(city.province,'广东省');
  const [area,count] = city.areas[0];
  const district = queryRows(rows,{province:city.province,city:city.city,area});
  assert.equal(district.total,count);
  assert.ok(district.items.every(x=>x.city==='深圳市' && x.district===area));
  const shanghai = queryRows(rows,{province:'上海市'});
  assert.equal(shanghai.city,'上海市');
  assert.ok(shanghai.areas.some(([name])=>name==='浦东新区'));
  const changed = queryRows(rows,{province:'浙江省',city:'深圳市',area});
  assert.equal(changed.area,'');
  assert.ok(changed.total && changed.items.every(x=>x.province==='浙江省'));
});
