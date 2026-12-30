'use client';
import { useState, useEffect, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import Image from 'next/image';
import {
  cities,
  departments,
  hospitals,
  staff,
  services,
  money,
  days,
  guides,
  type Hospital,
} from './model';
import {
  MapPin,
  ChevronDown,
  ChevronRight,
  Search,
  ArrowRight,
  ArrowLeft,
  Heart,
  GitCompareArrows,
  UserRound,
  Stethoscope,
  Siren,
  Cat,
  ShieldCheck,
  Clock3,
  Plus,
  Check,
  X,
  Hospital as Clinic,
  ClipboardList,
  PawPrint,
  FileSearch,
  Wallet,
  Scale,
} from 'lucide-react';
type Query = Record<string, string>;
type Store = {
  saved: number[];
  doctors: number[];
  compare: number[];
  history: number[];
  checks: string[];
  reports: string[];
};
const empty: Store = {
  saved: [],
  doctors: [],
  compare: [],
  history: [],
  checks: [],
  reports: [],
};
const nav = [
  ['home', '首页'],
  ['hospitals', '找医院'],
  ['doctors', '查医生'],
  ['guide', '就诊指南'],
  ['sources', '信源中心'],
];
const key = 'pet-owner-demo-2';
function flip<T>(a: T[], v: T) {
  return a.includes(v) ? a.filter((x) => x !== v) : [...a, v];
}
function Row({ children }: { children: ReactNode }) {
  return <div className="flexrow">{children}</div>;
}
function Badge({ children }: { children: ReactNode }) {
  return <span className="badge">{children}</span>;
}
function Pick({
  label,
  items,
  value,
  on,
}: {
  label: string;
  items: string[];
  value: string;
  on: (s: string) => void;
}) {
  return (
    <label className="pick">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => on(e.target.value)}
      >
        {items.map((t) => (
          <option key={t}>{t}</option>
        ))}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}
function Head({
  title,
  more,
  action,
}: {
  title: string;
  more?: string;
  action?: () => void;
}) {
  return (
    <div className="head">
      <h2>{title}</h2>
      {action && (
        <button onClick={action}>
          {more || '查看全部'}
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
}
export default function Prototype({ initial }: { initial: Query }) {
  const query = useSearchParams(),
    p = query ? Object.fromEntries(query.entries()) : initial;
  const page = p.page || 'home',
    city = cities.includes(p.city) ? p.city : cities[0],
    id = Number(p.id) || 0;
  const [s, set] = useState(empty),
    [loaded, ready] = useState(false),
    [toast, msg] = useState(''),
    [mode, setMode] = useState('hospitals');
  const [modal, show] = useState<{ title: string; body: ReactNode } | null>(
      null,
    ),
    dialog = useRef<HTMLDialogElement>(null);
  const h = hospitals[id] || hospitals[0],
    doc = staff[id] || staff[0],
    local = hospitals.filter((x) => x.city === city);
  const filter = p.q || '',
    pet = p.pet || '全部宠物',
    dept = p.dept || '全部科室',
    area = p.area || '全部区域',
    day = p.day || '全部日期';
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v) set({ ...empty, ...JSON.parse(v) });
    } catch {}
    ready(true);
  }, []);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem(key, JSON.stringify(s));
      } catch {
        msg('本次操作仅在当前页面有效');
      }
  }, [s, loaded]);
  useEffect(() => {
    if (page === 'hospital' && loaded)
      set((old) => ({
        ...old,
        history: [h.id, ...old.history.filter((x) => x !== h.id)].slice(0, 12),
      }));
  }, [page, h.id, loaded]);
  useEffect(() => {
    if (toast) {
      const t = setTimeout(() => msg(''), 2300);
      return () => clearTimeout(t);
    }
  }, [toast]);
  useEffect(() => {
    if (modal) dialog.current?.showModal();
    else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    show(null);
  }, [query]);
  function go(next: string, fields: Query = {}, stay = false) {
    const q = new URLSearchParams({ city, page: next, ...fields });
    for (const k of Object.keys(fields)) if (!fields[k]) q.delete(k);
    window.history.pushState({ petNav: true }, '', (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/demo?' + q);
    if (!stay) window.scrollTo({ top: 0, behavior: 'instant' });
    show(null);
  }
  function update(fields: Query) {
    go(page, { ...p, ...fields }, true);
  }
  function openHospital(x: Hospital) {
    go('hospital', { id: String(x.id), city: x.city });
  }
  function openDoc(d: typeof doc) {
    go('doctor', { id: String(d.id), city: hospitals[d.hospital].city });
  }
  function toggle(k: 'saved' | 'doctors' | 'compare', v: number) {
    if (k === 'compare' && s.compare.length === 3 && !s.compare.includes(v)) {
      msg('最多对比 3 家，请先移除一家');
      return;
    }
    set({ ...s, [k]: flip(s[k], v) });
  }
  function fav(v: number, doctor = false) {
    const k = doctor ? 'doctors' : 'saved',
      yes = s[k].includes(v);
    return (
      <button
        className={'fav ' + (yes ? 'liked' : '')}
        aria-label={yes ? '取消收藏' : '加入收藏'}
        aria-pressed={yes}
        onClick={() => {
          toggle(k, v);
          msg(yes ? '已移出收藏' : '已加入「我的」收藏');
        }}
      >
        <Heart size={20} fill={yes ? 'currentColor' : 'none'} />
      </button>
    );
  }
  function compare(x: Hospital) {
    const active = s.compare.includes(x.id);
    return (
      <button
        className={'outline ' + (active ? 'chosen' : '')}
        onClick={() => toggle('compare', x.id)}
      >
        {active ? <Check size={15} /> : <Plus size={15} />}
        {active ? '已加入' : '加入对比'}
      </button>
    );
  }
  function source(x: Hospital, field = '医院资料') {
    const conflict = x.id % 6 === 1 && field === '医院资料';
    show({
      title: field + ' · 来源核对',
      body: (
        <>
          <h3>{x.name}</h3>
          <p>以下为模拟证据，展示字段、时间和不同来源之间的关系。</p>
          <div className="soft">
            <b>
              {field === '收费项目'
                ? '院方价目表'
                : field === '医生排班'
                  ? '院方排班表'
                  : '机构公示页'}{' '}
              · 03 月 18 日
            </b>
            <p>
              {field === '收费项目'
                ? x.fees
                    .map((fee, k) =>
                      fee ? services[k].name + ' ' + money(fee) : '',
                    )
                    .filter(Boolean)
                    .join('，')
                : field === '医生排班'
                  ? x.staff
                      .map(
                        (d) =>
                          d.name +
                          ' ' +
                          d.days.map((v) => days[v]).join('、') +
                          ' ' +
                          d.slot,
                      )
                      .join('；')
                  : x.address + ' · ' + x.hours}
            </p>
          </div>
          <div className="soft">
            <b>
              {field === '医院资料' ? '院方资料页' : '院方补充说明'} · 03 月 15
              日
            </b>
            <p>
              {conflict
                ? '营业时间 09:00–20:00，与公示页不一致，需联系院方确认。'
                : field === '医院资料'
                  ? x.address + ' · ' + x.hours
                  : field === '医生排班'
                    ? '排班可能临时调整，需向分院确认。'
                    : '价格按单次记录，附加项目单独计费。'}
            </p>
          </div>
          <button className="primary" onClick={() => report(x, field)}>
            反馈资料问题
          </button>
        </>
      ),
    });
  }
  function report(x: Hospital, field: string) {
    show({
      title: '反馈资料问题',
      body: (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            set({
              ...s,
              reports: [
                x.name + ' · ' + f.get('field') + ' · ' + f.get('detail'),
                ...s.reports,
              ],
            });
            show(null);
            go('mine', { tab: '我的反馈' });
          }}
        >
          <b>{x.name}</b>
          <select name="field" defaultValue={field}>
            <option>医院资料</option>
            <option>医生排班</option>
            <option>收费项目</option>
          </select>
          <textarea
            name="detail"
            required
            maxLength={300}
            placeholder="描述发现的问题和核对依据，请勿填写个人信息"
          />
          <p>反馈仅在本机模拟保存，不会发送给医院。</p>
          <button className="primary">保存模拟反馈</button>
        </form>
      ),
    });
  }
  function cityPick() {
    return (
      <div className="city">
        <MapPin size={17} />
        <Pick
          label="当前城市"
          items={cities}
          value={city}
          on={(v) =>
            go(['doctor', 'hospital'].includes(page) ? 'hospitals' : page, {
              city: v,
            })
          }
        />
      </div>
    );
  }
  function search(type: string) {
    const hint =
      type === 'doctors'
        ? '医生姓名、科室或医院'
          : '医院名称、区域或科室';
    return (
      <form
        className="searchbox"
        onSubmit={(e) => {
          e.preventDefault();
          const q = String(
            new FormData(e.currentTarget).get('term') || '',
          ).trim();
          go(type, {
            q,
          });
        }}
      >
        <Search size={21} />
        <input
          type="search"
          name="term"
          key={filter + type}
          defaultValue={filter}
          placeholder={'搜索' + hint}
          aria-label={'搜索' + hint}
        />
        <button className="primary">搜索</button>
      </form>
    );
  }
  function logo(x: Hospital) {
    return (
      <div className={'clinic-logo tone' + (x.id % 6)}>
        {
          [
            <PawPrint key="a" />,
            <Clinic key="b" />,
            <Cat key="c" />,
            <Stethoscope key="d" />,
            <Heart key="e" />,
            <ShieldCheck key="f" />,
          ][x.id % 6]
        }
      </div>
    );
  }
  function hospitalCard(x: Hospital) {
    return (
      <article className="hcard" key={x.id}>
        {logo(x)}
        <div className="grow">
          <Row>
            <button className="title" onClick={() => openHospital(x)}>
              {x.name}
            </button>
            {fav(x.id)}
          </Row>
          <div className="tags">
            {x.night && <span className="urgent">24h 急诊</span>}
            {x.cats.slice(0, 3).map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
          <div className="meta">
            <MapPin size={14} />
            {x.distance} km · {x.address}
            <span />
            <Clock3 size={14} />
            {x.hours}
          </div>
          <div className="footline">
            <button className="source" onClick={() => source(x)}>
              <ShieldCheck size={15} />
              {x.id % 6 === 1 ? '营业时间待核对' : '查看 2 个信源'}
            </button>
            {compare(x)}
            <button className="link" onClick={() => openHospital(x)}>
              查看医院
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </article>
    );
  }
  function doctorCard(d: typeof doc) {
    const x = hospitals[d.hospital];
    return (
      <article className="hcard" key={d.id}>
        <div className={'avatar tone' + (d.id % 6)}>{d.name[0]}</div>
        <div className="grow">
          <Row>
            <button className="title" onClick={() => openDoc(d)}>
              {d.name}
            </button>
            <small>执业兽医师 · 从业 {d.years} 年</small>
            {fav(d.id, true)}
          </Row>
          <button className="subtle" onClick={() => openHospital(x)}>
            {x.name}
          </button>
          <div className="tags">
            {d.focus.map((f) => (
              <Badge key={f}>{f}</Badge>
            ))}
          </div>
          <div className="footline">
            <small>
              {d.days.map((v) => days[v]).join(' / ')} · {d.slot}
            </small>
            <button className="link" onClick={() => openDoc(d)}>
              查看排班
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      </article>
    );
  }
  function blank(label = '暂时没有匹配的结果', target = 'hospitals') {
    return (
      <div className="panel empty">
        <FileSearch />
        <h3>{label}</h3>
        <button className="link" onClick={() => go(target)}>
          浏览全部
          {target === 'doctors' ? '医生' : '医院'}
          <ArrowRight size={15} />
        </button>
      </div>
    );
  }
  const matches = (v: string) => v.toLowerCase().includes(filter.toLowerCase());
  function hospitalMatch(x: Hospital) {
    return (
      (pet === '全部宠物' || x.pets.includes(pet)) &&
      (area === '全部区域' || x.zone === area) &&
      (!p.night || x.night)
    );
  }
  function directory(doctors = false) {
    const docs = staff.filter((d) => {
      const x = hospitals[d.hospital];
      return (
        x.city === city &&
        hospitalMatch(x) &&
        matches([d.name, x.name, ...d.focus].join(' ')) &&
        (dept === '全部科室' || d.focus.includes(dept)) &&
        (day === '全部日期' || d.days.includes(days.indexOf(day)))
      );
    });
    const rows = local.filter(
      (x) =>
        hospitalMatch(x) &&
        matches(
          [
            x.name,
            x.address,
            ...x.cats,
            ...x.facilities,
            x.night ? '24小时急诊' : '',
          ].join(' '),
        ) &&
        (dept === '全部科室' || x.cats.includes(dept)),
    );
    return (
      <>
        <div className="panel filters">
          {search(page)}
          <Row>
            <Pick
              label="宠物"
              items={['全部宠物', '猫', '犬', '异宠']}
              value={pet}
              on={(v) => update({ pet: v })}
            />
            <Pick
              label="区域"
              items={['全部区域', ...local.map((x) => x.zone)]}
              value={area}
              on={(v) => update({ area: v })}
            />
            <Pick
              label="科室"
              items={['全部科室', ...departments]}
              value={dept}
              on={(v) => update({ dept: v })}
            />
            {doctors ? (
              <Pick
                label="出诊时间"
                items={['全部日期', ...days]}
                value={day}
                on={(v) => update({ day: v })}
              />
            ) : (
              <>
                <button
                  className={p.night ? 'chosen outline' : 'outline'}
                  onClick={() => update({ night: p.night ? '' : '1' })}
                >
                  24h 急诊
                </button>
              </>
            )}
            <button className="link" onClick={() => go(page)}>
              重置
            </button>
          </Row>
        </div>
        <p className="hint">
          {city} ·{' '}
          {doctors
            ? docs.length + ' 位医生，排班以院方确认为准'
            : rows.length + ' 家医院，距离为模拟值'}
        </p>
        <div className="cards">
          {doctors
            ? docs.length
              ? docs.map(doctorCard)
              : blank(undefined, page)
            : rows.length
              ? rows.map(hospitalCard)
              : blank()}
        </div>
      </>
    );
  }
  function home() {
    const hot =
      mode === 'doctors'
          ? ['猫科', '骨科', '眼科', '皮肤科', '异宠科']
          : ['24小时急诊', '猫科', '异宠科', '骨科', '口腔科'];
    const shortcuts = [
      {
        label: '夜间急诊',
        sub: '查 24 小时医院',
        icon: Siren,
        to: () => go('hospitals', { night: '1' }),
      },
      {
        label: '按科室找',
        sub: '匹配就诊需求',
        icon: Stethoscope,
        to: () =>
          show({
            title: '选择就诊科室',
            body: (
              <div className="tags">
                {departments.map((d) => (
                  <button
                    className="outline"
                    key={d}
                    onClick={() => go('hospitals', { dept: d })}
                  >
                    {d}
                  </button>
                ))}
              </div>
            ),
          }),
      },
      {
        label: '查医生',
        sub: '查看出诊信息',
        icon: UserRound,
        to: () => go('doctors'),
      },
      {
        label: '医院对比',
        sub: '多维度看差异',
        icon: Scale,
        to: () => go('compare'),
      },
      {
        label: '就诊清单',
        sub: '准备就诊资料',
        icon: ClipboardList,
        to: () => go('guide'),
      },
    ];
    return (
      <>
        <section className="banner">
          <div className="frame hero-content">
            <Image
              src="/hero.webp"
              width={1774}
              height={887}
              sizes="(max-width: 660px) 39vw, (max-width: 900px) 42vw, 48vw"
              alt=""
              loading="eager"
              fetchPriority="high"
            />
            <div className="hero-text">
              <h1>
                给毛孩子找医院，<em>心里有数</em>
              </h1>
              <p>查医院、看医生，查看每项资料的出处</p>
              <div className="searchtabs">
                {nav.slice(1, 3).map(([k, n]) => (
                  <button
                    key={k}
                    className={mode === k ? 'active' : ''}
                    onClick={() => setMode(k)}
                  >
                    {n}
                  </button>
                ))}
              </div>
              {search(mode)}
              <div className="hotwords">
                <span>热门搜索</span>
                {hot.map((t) => (
                  <button key={t} onClick={() => go(mode, { q: t })}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
        <div className="frame home">
          <div className="quick panel">
            {shortcuts.map(({ label, sub, icon: Icon, to }, i) => (
              <button key={label} onClick={to}>
                <span className={'tile tone' + [4, 0, 1, 3, 2][i]}>
                  <Icon />
                </span>
                <div>
                  <b>{label}</b>
                  <small>{sub}</small>
                </div>
              </button>
            ))}
          </div>
          <div className="columns">
            <section>
              <Head
                title={city + '宠物医院'}
                action={() => go('hospitals')}
                more="全部医院"
              />
              <div className="stack">{local.slice(0, 3).map(hospitalCard)}</div>
            </section>
            <aside className="stack">
              <div className="panel">
                <Head title="就诊指南" action={() => go('guide')} />
                {guides.map((g, i) => (
                  <button
                    key={i}
                    className="price-row"
                    onClick={() => go('guide', { id: String(i) })}
                  >
                    {g[1]}
                    <ChevronRight size={15} />
                  </button>
                ))}
              </div>
            </aside>
          </div>
        </div>
      </>
    );
  }
  function doctor() {
    const x = hospitals[doc.hospital];
    return (
      <div className="columns">
        <div className="stack">
          <div className="panel stack">
            <Row>
              <div className={'avatar tone' + (doc.id % 6)}>{doc.name[0]}</div>
              <div>
                <h2>{doc.name}</h2>
                <small>执业兽医师 · 从业 {doc.years} 年</small>
              </div>
              {fav(doc.id, true)}
            </Row>
            <button className="link" onClick={() => openHospital(x)}>
              {x.name}
              <ChevronRight size={16} />
            </button>
            <div className="tags">
              {doc.focus.map((t) => (
                <Badge key={t}>{t}</Badge>
              ))}
            </div>
            <p>
              接诊方向为{doc.focus.join('、')}。分院接诊物种包括
              {x.pets.join('、')}，请提前确认医生是否接诊你的宠物。
            </p>
          </div>
          <div className="panel stack">
            <Head
              title="每周出诊安排"
              action={() => source(x, '医生排班')}
              more="排班来源"
            />
            <div className="week">
              {days.map((d, i) => (
                <div key={d} className={doc.days.includes(i) ? 'yes' : ''}>
                  <b>{d}</b>
                  <small>
                    {doc.days.includes(i) ? doc.slot.slice(0, 5) : '—'}
                  </small>
                </div>
              ))}
            </div>
            <p>
              {doc.days.map((v) => days[v]).join('、')} {doc.slot} ·
              其他时间暂无排班资料
            </p>
          </div>
        </div>
        <div className="stack">
          <h3>同院医生</h3>
          {x.staff.filter((d) => d.id !== doc.id).map(doctorCard)}
        </div>
      </div>
    );
  }
  function hospital() {
    return (
      <div className="stack">
        <div className="panel stack">
          <Row>
            {logo(h)}
            <div>
              <h2>{h.name}</h2>
              <p>
                {h.city} · {h.address} · {h.distance} km
              </p>
            </div>
            {fav(h.id)}
          </Row>
          <div className="tags">
            {h.cats.map((t) => (
              <Badge key={t}>{t}</Badge>
            ))}
          </div>
          <Row>
            <Clock3 size={16} />
            {h.hours}
            {h.night ? ' · 夜间接诊需确认' : ''}
            <button className="source" onClick={() => source(h)}>
              <ShieldCheck size={15} />
              {id % 6 === 1 ? '时间有冲突 · 查看两份记录' : '查看资料来源'}
            </button>
          </Row>
          <Row>
            {compare(h)}
            <button className="link" onClick={() => report(h, '医院资料')}>
              资料纠错
            </button>
          </Row>
        </div>
        <div className="columns">
          <div className="stack">
            <Head
              title="本院医生"
              more="查看排班来源"
              action={() => source(h, '医生排班')}
            />
            {h.staff.map(doctorCard)}
            <div className="panel stack">
              <h3>就诊环境与设施</h3>
              <p>接诊物种 · {h.pets.join('、')}</p>
              <p>院内设施 · {h.facilities.join('、')}</p>
              <p>执业许可证 · 暂无可核验材料</p>
              <button className="link" onClick={() => go('guide', { id: '0' })}>
                查看就诊准备清单
                <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <div className="panel">
            <Head
              title="本院价格表"
              action={() => source(h, '收费项目')}
              more="报价来源"
            />
            {h.fees.map(
              (f, k) =>
                f && (
                  <div className="price-row" key={k}>
                    {services[k].name}
                    <b>{money(f)}</b>
                  </div>
                ),
            )}
          </div>
        </div>
      </div>
    );
  }
  function comparePage() {
    const list = s.compare.map((k) => hospitals[k]);
    const rows: [string, (x: Hospital) => ReactNode][] = [
      ['位置', (x) => x.city + ' · ' + x.address],
      ['模拟距离', (x) => (x.city === city ? x.distance + ' km' : '跨城市')],
      ['接诊时间', (x) => x.hours + (x.id % 6 === 1 ? '（待核对）' : '')],
      ['接诊物种', (x) => x.pets.join('、')],
      ['科室', (x) => x.cats.join('、')],
      ['设施', (x) => x.facilities.join('、')],
      [
        '医生排班',
        (x) =>
          x.staff.map((d) => (
            <button key={d.id} className="link" onClick={() => openDoc(d)}>
              {d.name}
              <ChevronRight size={13} />
            </button>
          )),
      ],
      [
        '核对信源',
        (x) => (
          <button className="link" onClick={() => source(x)}>
            查看记录
          </button>
        ),
      ],
    ];
    return (
      <div className="stack">
        <div className="panel stack">
          <Head
            title={'已选 ' + list.length + ' / 3 家医院'}
            action={() => set({ ...s, compare: [] })}
            more="全部移除"
          />
          {list.length < 3 && (
            <>
              <p>从{city}的医院中添加，也可以切换城市。</p>
              <div className="tags">
                {local
                  .filter((x) => !list.includes(x))
                  .map((x) => (
                    <button
                      className="outline"
                      key={x.id}
                      onClick={() => toggle('compare', x.id)}
                    >
                      <Plus size={14} />
                      {x.brand}
                    </button>
                  ))}
              </div>
            </>
          )}
        </div>
        {list.length > 0 && (
          <div className="panel scroll">
            <table>
              <thead>
                <tr>
                  <th>对比项</th>
                  {list.map((x) => (
                    <th key={x.id}>
                      <button className="title" onClick={() => openHospital(x)}>
                        {x.name}
                      </button>
                      <button
                        className="source"
                        onClick={() => toggle('compare', x.id)}
                      >
                        移除
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, render]) => (
                  <tr key={name}>
                    <th>{name}</th>
                    {list.map((x) => (
                      <td key={x.id}>{render(x)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }
  function guide() {
    const g = guides[id] || guides[0];
    return (
      <div className="columns">
        <div className="panel stack">
          <h2>{g[1]}</h2>
          <p>
            已完成 {g.slice(2).filter((t) => s.checks.includes(t)).length} / 3
          </p>
          {g.slice(2).map((t) => (
            <label className="fee" key={t}>
              <input
                type="checkbox"
                checked={s.checks.includes(t)}
                onChange={() => set({ ...s, checks: flip(s.checks, t) })}
              />
              {t}
            </label>
          ))}
          <button
            className="link"
            onClick={() =>
              go(
                ['doctors', 'hospitals', 'hospitals', 'doctors'][guides.indexOf(g)],
                g === guides[1] ? { night: '1' } : {},
              )
            }
          >
            {
              ['选择医生', '查询夜间医院', '查看医院档案', '查询医生'][
                guides.indexOf(g)
              ]
            }
            <ArrowRight size={15} />
          </button>
        </div>
        <div className="panel">
          <h3>就诊准备</h3>
          {guides.map((v, i) => (
            <button
              key={i}
              className={'price-row ' + (v === g ? 'active' : '')}
              onClick={() => go('guide', { id: String(i) })}
            >
              {v[0]}
              <ChevronRight size={15} />
            </button>
          ))}
        </div>
      </div>
    );
  }
  function mine() {
    const tabs = ['收藏医院', '收藏医生', '浏览历史', '我的反馈'],
      tab = p.tab || tabs[0],
      ids = tab === tabs[0] ? s.saved : s.history;
    return (
      <div className="stack">
        <div className="tags">
          {tabs.map((t) => (
            <button
              key={t}
              className={'outline ' + (t === tab ? 'chosen' : '')}
              onClick={() => update({ tab: t })}
            >
              {t}
            </button>
          ))}
        </div>
        {tab === tabs[3] ? (
          <div className="panel stack">
            {s.reports.length
              ? s.reports.map((r, i) => (
                  <div className="soft" key={i}>
                    本地草稿 · {r}
                  </div>
                ))
              : '暂无反馈，可在医院详情页反馈资料问题。'}
          </div>
        ) : tab === tabs[1] ? (
          s.doctors.length ? (
            s.doctors.map((v) => doctorCard(staff[v]))
          ) : (
            blank('还没有收藏医生', 'doctors')
          )
        ) : ids.length ? (
          ids.map((v) => hospitalCard(hospitals[v]))
        ) : (
          blank('还没有相关医院')
        )}
        <small>收藏和对比保存在本浏览器。</small>
        <button
          className="link"
          onClick={() =>
            show({
              title: '重置体验原型？',
              body: (
                <>
                  <p>将清除本原型的本地收藏、浏览、对比和反馈。</p>
                  <button
                    className="primary"
                    onClick={() => {
                      set(empty);
                      go('home');
                    }}
                  >
                    确认重置
                  </button>
                </>
              ),
            })
          }
        >
          重置本地体验
        </button>
      </div>
    );
  }
  function sources() {
    return (
      <div className="stack">
        <div className="panel stack">
          <h2>如何判断信息是否可靠？</h2>
          <p>
            逐项对照资料来源、采集时间和原始描述。若营业时间不一致，优先向分院确认。未提供的价格和资质保留为空。
          </p>
          <p>此处使用虚构记录模拟核验流程，未连接真实机构或外部网页。</p>
        </div>
        {local.map((x) => (
          <div className="panel stack" key={x.id}>
            <Row>
              <button className="title" onClick={() => openHospital(x)}>
                {x.name}
              </button>
              <Badge>{x.id % 6 === 1 ? '时间有冲突' : '地址与时间一致'}</Badge>
            </Row>
            <Row>
              {['医院资料', '医生排班'].map((t) => (
                <button
                  className="outline"
                  key={t}
                  onClick={() => source(x, t)}
                >
                  {t}
                  <ChevronRight size={14} />
                </button>
              ))}
            </Row>
          </div>
        ))}
      </div>
    );
  }
  const titles: Query = {
    hospitals: '查找医院',
    doctors: '查找医生',
    guide: '就诊指南',
    sources: '信源中心',
    mine: '我的',
    compare: '医院对比',
    doctor: '医生详情',
    hospital: '医院档案',
  };
  const pages: Record<string, () => ReactNode> = {
    hospitals: () => directory(),
    doctors: () => directory(true),
    hospital,
    doctor,
    guide,
    sources,
    mine,
    compare: comparePage,
  };
  return (
    <div className="proto">
      <header>
        <div className="frame nav">
          <button className="brandname" onClick={() => go('home')}>
            <img src={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/icon.svg'} width="38" alt="" />
            宠医信源
          </button>
          {cityPick()}
          <nav>
            {nav.map(([k, n]) => (
              <button
                key={k}
                className={page === k || page + 's' === k ? 'current' : ''}
                onClick={() => go(k)}
              >
                {n}
              </button>
            ))}
          </nav>
          <button className="comparelink" onClick={() => go('compare')}>
            <GitCompareArrows size={19} />
            对比{s.compare.length > 0 && <b>{s.compare.length}</b>}
          </button>
          <button className="my" onClick={() => go('mine')}>
            <UserRound size={18} />
            我的
          </button>
        </div>
      </header>
      <main>
        <div className="demo-tag">虚构演示 · <a href={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/'}>返回公开资料</a></div>
        {titles[page] ? (
          <div className="frame sub">
            <button
              className="back"
              onClick={() => {
                if (history.state?.petNav) history.back();
                else go('home');
              }}
            >
              <ArrowLeft size={16} />
              返回
            </button>
            <h1>{titles[page]}</h1>
            {pages[page]()}
          </div>
        ) : (
          home()
        )}
      </main>
      <footer className="frame">
        <span>宠医信源 · 交互原型</span>
        医院、医生、距离、排班及价格均为虚构示例，请勿用于实际就诊。
      </footer>
      {s.compare.length > 0 &&
        ['home', 'hospitals', 'hospital'].includes(page) && (
          <button className="float" onClick={() => go('compare')}>
            <Scale size={18} />
            对比医院（{s.compare.length}/3）
            <ArrowRight size={15} />
          </button>
        )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      <dialog
        ref={dialog}
        onCancel={() => show(null)}
        onClick={(e) => {
          if (e.target === dialog.current) show(null);
        }}
      >
        <div className="stack">
          <Row>
            <h2>{modal?.title}</h2>
            <button
              aria-label="关闭"
              className="fav"
              onClick={() => show(null)}
            >
              <X size={20} />
            </button>
          </Row>
          {modal?.body}
        </div>
      </dialog>
    </div>
  );
}
