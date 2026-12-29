import test from 'node:test';
import assert from 'node:assert/strict';
import { roster, prices } from '../src/records/visit-model';
import { services } from '../src/prototype/model';
const clinic = {
  id: 'pet_ae2f136239224df780c1ca17',
  name: '测试',
  place: '上海',
  hours: '周一至周日 10:00-18:00',
  tags: ['口腔'],
};
test('weekly roster lists each doctor with weekday and time information', () => {
  const doctors = roster(clinic);
  assert.equal(doctors.length, 3);
  for (const d of doctors) {
    assert.ok(d.slot.slice(0, 5) >= '10:00' && d.slot.slice(-5) <= '18:00');
    assert.ok(d.days.length && d.days.every(day => day >= 0 && day < 7));
  }
});
test('all services have a price range or an explicit missing value', () => {
  const fees = prices(clinic);
  assert.equal(fees.length, services.length);
  assert.ok(fees.every(f => f === null || (f.low > 0 && f.low <= f.high)));
  assert.equal(fees[11], null);
});

import { doctorPage } from '../src/records/doctors';
import { records, summarize } from '../src/records/data';
import { doctorPath, publicClinic } from '../src/records/visit-model';

test('doctor results belong to the same hospital roster and profile URLs', async () => {
  const hospital = 'pet_ae2f136239224df780c1ca17';
  const row = (await records()).byId.get(hospital)!;
  const clinic = publicClinic(summarize(row));
  const result = await doctorPage({hospital});
  assert.equal(result.items.length, 3);
  for (const d of roster(clinic)) {
    const item = result.items.find(v => v.href === doctorPath(hospital,d.id))!;
    assert.equal(item.branch,row.name);
    assert.equal(item.name,d.name);
    assert.equal(item.years,d.years);
    assert.equal(item.slot,d.slot);
    assert.deepEqual(item.days,d.days.slice().sort());
    assert.ok(!("fee" in item));
  }
  const selected = await doctorPage({q:'林知夏 宠颐生景源',city:'上海市',weekday:'周五'});
  assert.ok(selected.items.some(v=>v.href===doctorPath(hospital,0)));
  assert.equal((await doctorPage({hospital,city:'北京市'})).total,0);
});

import { articleLinks } from '../src/records/related';
import { stories } from '../src/records/learn-data';
import { clinicDoctors } from '../src/records/doctors';

test('every article links to directory doctors without publishing service prices', async () => {
  const data = await records();
  for (const story of stories) {
    const links = await articleLinks({id:story.id,city:'上海市'});
    assert.ok(links && links.clinics.length);
    for (const {doctor,tag} of links.clinics) {
      assert.equal(doctor.city,'上海市');
      if (links.dept) assert.ok(doctor.focus.includes(links.dept));
      assert.ok(clinicDoctors(data.byId.get(doctor.hospital)!).some(d=>d.href===doctor.href));
      if (links.urgent) assert.ok(tag==='急诊'||tag==='24小时');
    }
    assert.ok(!('fees' in links));
  }
});

test('articles opened from a profile retain the exact doctor and clinic', async () => {
  const hospital = clinic.id;
  const profile = publicClinic(summarize((await records()).byId.get(hospital)!));
  const doctorId = String(roster(profile)[1].id);
  const links = await articleLinks({id:'9', hospital, doctorId});
  assert.ok(links);
  assert.equal(links.clinics[0].doctor.href,doctorPath(hospital,Number(doctorId)));
  assert.equal(links.clinics[0].doctor.hospital,hospital);
});

import { scenes } from '../src/records/scenes';

test('guide scenarios keep the city, directory profiles and reading list aligned', async () => {
  const directory = await records();
  for (const s of scenes) {
    const scene = s;
    const id = 'guide-'+s.id;
    const article = stories.find(t=>t.id===id);
    assert.equal(article?.category,'就诊指南');
    assert.equal(article?.title,scene.checklist[1]);
    const data = await articleLinks({id,city:'上海市'});
    assert.ok(data);
    assert.ok(scene.articles.every(id=>stories.some(t=>t.id===id)));
    assert.ok(data.clinics.length);
    for (const {doctor,tag} of data.clinics) {
      assert.equal(doctor.city,'上海市');
      assert.ok(clinicDoctors(directory.byId.get(doctor.hospital)!).some(d=>d.href===doctor.href));
      if (s.id==='emergency') assert.ok(tag==='急诊'||tag==='24小时');
    }
  }
  assert.equal(await articleLinks({id:'guide-unknown'}),undefined);
  assert.equal((await articleLinks({id:'guide-emergency',city:'无匹配城市'}))!.clinics.length,0);
});

test('admin edits override a single roster and price without mutating the baseline', () => {
  const before = roster(clinic);
  const edit = {
    doctors:{[before[1].id]:{name:'测试医生',years:6,days:[1,3],slot:'10:00–12:00'}},
    fees:{0:{low:55,high:85},1:null},
  };
  const modified = {...clinic,edit};
  assert.equal(roster(modified)[1].name,'测试医生');
  assert.equal(roster(modified)[1].id,before[1].id);
  assert.deepEqual(roster(modified)[1].days,[1,3]);
  assert.deepEqual(roster(modified)[0],before[0]);
  assert.deepEqual(prices(modified)[0],edit.fees[0]);
  assert.equal(prices(modified)[1],null);
  assert.ok(prices(clinic)[1]);
  assert.deepEqual(roster(clinic),before);
});

import { articles } from '../src/records/editorial';

test('article drafts stay out of public lists and published edits replace existing IDs',()=>{
  const story = {...stories[0],title:'临时测试标题'};
  const entry = {story,draft:true};
  const changes = {version:1,clinics:{},articles:{[story.id]:entry},log:[]};
  assert.equal(articles(changes).find(t=>t.id===story.id),undefined);
  assert.equal(articles(changes,true)[0].title,story.title);
  entry.draft=false;
  assert.deepEqual(articles(changes).filter(t=>t.id===story.id),[story]);
  assert.notEqual(stories[0].title,story.title);
});
