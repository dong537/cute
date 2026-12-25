import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cities,
  hospitals,
  staff,
  total,
  services,
} from '../src/prototype/model';

test('demo cities have hospitals with connected rosters and consistent quotes', () => {
  for (const city of cities) {
    const rows = hospitals.filter((h) => h.city === city);
    assert.ok(rows.length >= 3);
    assert.ok(rows.some((h) => h.night));
    for (const h of rows) {
      assert.equal(h.fees.length, services.length);
      assert.equal(h.night, !!h.fees[1]);
      assert.ok(h.fees.every((f) => !f || f.low <= f.high));
      for (const d of h.staff) {
        assert.equal(staff[d.id], d);
        assert.equal(d.hospital, h.id);
        assert.ok(d.focus.every((t) => h.cats.includes(t)));
      }
    }
  }
});
test('missing prices and empty selections never produce misleading totals', () => {
  assert.equal(total(hospitals[1], [1, 4]), null);
  assert.equal(total(hospitals[0], []), null);
  assert.deepEqual(total(hospitals[0], [0, 4]), { low: 100, high: 170 });
});
test('simulated consultations stay inside branch opening hours', () => {
  for (const h of hospitals) {
    if (h.night) continue;
    for (const d of h.staff) {
      assert.ok(d.slot.slice(0, 5) >= h.hours.slice(0, 5));
      assert.ok(d.slot.slice(-5) <= h.hours.slice(-5));
    }
  }
});
test('budgets include repeated items and do not silently price missing services', () => {
  assert.deepEqual(total(hospitals[0], [0, 4, 4]), { low: 170, high: 280 });
  assert.equal(total(hospitals[1], [1, 4, 4]), null);
});
