'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition, useRef } from 'react';
import {
  MapPin,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Search,
  SlidersHorizontal,
  RotateCcw,
  LayoutGrid,
  List,
  Clock3,
  Link2,
  X,
  ArrowRight,
} from 'lucide-react';
import { Favorite } from './site-shell';
import { formatCount, formatDate, sourceNames } from './display';
import type { Results, Params } from '@/lib/hospitals';
function Building({ index }: { index: number }) {
  return (
    <svg
      aria-hidden="true"
      className={'building color' + (index % 4)}
      viewBox="0 0 72 72"
      fill="none"
    >
      <path
        d="M9 58h54"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <rect
        x="12"
        y="30"
        width="48"
        height="27"
        rx="3"
        fill="currentColor"
        opacity=".42"
      />
      <path
        d="M12 36h48M12 44h48M12 52h48"
        stroke="white"
        strokeWidth="3"
        strokeDasharray="6 4"
        strokeDashoffset="-2"
      />
      <rect x="23" y="16" width="26" height="42" rx="3" fill="currentColor" />
      <path
        d="M36 22v10m-5-5h10"
        stroke="white"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M28 39h16M28 45h16"
        stroke="white"
        strokeWidth="3"
        strokeDasharray="6 4"
      />
      <path d="M31 57v-7h10v7" fill="white" />
    </svg>
  );
}
export default function Directory({
  params: p,
  data: d,
}: {
  params: Params;
  data: Results;
}) {
  const router = useRouter(),
    [pending, start] = useTransition();
  const [area, setArea] = useState(false),
    [term, setTerm] = useState(''),
    [filters, setFilters] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const grid = p.view === 'grid';
  function url(next: Params) {
    const query = new URLSearchParams();
    Object.entries({ ...p, page: '', ...next }).forEach(([k, v]) => {
      if (v) query.set(k, v);
    });
    return query.size ? '/?' + query : '/';
  }
  function change(next: Params) {
    start(() => router.push(url(next), { scroll: false }));
  }
  function reset() {
    if (input.current) input.current.value = '';
    start(() => router.push('/', { scroll: false }));
  }
  function select(city = '', province = '') {
    change({ city, province });
    setArea(false);
    setTerm('');
  }
  const first = Math.max(1, Math.min(d.page - 2, d.pages - 4));
  const location = p.city || p.province || '全国';
  return (
    <div className="directory">
      <section className="hero">
        <div className="wrap hero-in">
          <img className="scene" src="/hero.webp" width="1774" height="887" alt="" />
          <div className="hero-copy">
            <h1>全国宠物医院查询</h1>
            <p>查询医院资料，追溯原始信源</p>
            <form
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setArea(false);
                change({ q: input.current?.value.trim() });
              }}
            >
              <button
                type="button"
                className="where"
                aria-expanded={area}
                onClick={() => setArea(!area)}
              >
                <MapPin size={19} />
                <span>{location}</span>
                <ChevronDown size={15} />
              </button>
              <input
                key={p.q || ''}
                ref={input}
                type="search"
                defaultValue={p.q}
                maxLength={100}
                aria-label="搜索医院"
                placeholder="搜索医院名称、地址或服务"
              />
              <button className="go">
                <Search size={19} />
                搜索
              </button>
            </form>
            {area && (
              <>
                <button
                  className="shield"
                  aria-label="关闭地区选择"
                  onClick={() => setArea(false)}
                />
                <div
                  className="area-panel"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setArea(false);
                  }}
                >
                  <div className="line">
                    <input
                      autoFocus
                      value={term}
                      placeholder="搜索省份或城市"
                      onChange={(e) => setTerm(e.target.value)}
                    />
                    <button aria-label="关闭" onClick={() => setArea(false)}>
                      <X size={19} />
                    </button>
                  </div>
                  <button onClick={() => select()}>全国</button>
                  {[d.provinces, d.cities].map((group, i) => (
                    <section key={i}>
                      <b>{i ? '城市' : '省份 / 直辖市'}</b>
                      <div>
                        {group
                          .filter((r) => r.name.includes(term.trim()))
                          .map((r) => (
                            <button
                              key={r.name}
                              onClick={() =>
                                i ? select(r.name) : select('', r.name)
                              }
                            >
                              {r.name}
                            </button>
                          ))}
                      </div>
                    </section>
                  ))}
                  {!d.cities
                    .concat(d.provinces)
                    .some((r) => r.name.includes(term.trim())) && (
                    <p>没有找到该地区</p>
                  )}
                </div>
              </>
            )}
            <div className="hot">
              <span>热门城市</span>
              {[
                '北京',
                '上海',
                '广州',
                '深圳',
                '成都',
                '杭州',
                '重庆',
                '武汉',
              ].map((c) => (
                <button
                  key={c}
                  className={p.city === c + '市' ? 'on' : ''}
                  onClick={() => select(c + '市')}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
      <div className="wrap directory-body" id="results">
        <aside className={'facets ' + (filters ? 'expanded' : '')}>
          <div className="line">
            <button
              className="filter-heading"
              aria-expanded={filters}
              onClick={() => setFilters(!filters)}
            >
              <SlidersHorizontal size={18} />
              筛选条件
              <ChevronDown size={15} />
            </button>
            <button onClick={reset} className="reset">
              <RotateCcw size={14} />
              重置
            </button>
          </div>
          {d.groups.map((g) => (
            <details open key={g.key}>
              <summary>
                {g.label}
                <ChevronDown size={16} />
              </summary>
              {g.values.map(({ name, count }) => {
                const selected = p[g.key]?.split(',') || [],
                  checked = selected.includes(name);
                return (
                  <label key={name}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        change({
                          [g.key]: (checked
                            ? selected.filter((s) => s !== name)
                            : [...selected, name]
                          ).join(','),
                        })
                      }
                    />
                    {name}
                    <small>{formatCount(count)}</small>
                  </label>
                );
              })}
            </details>
          ))}
        </aside>
        <section aria-busy={pending} className="results">
          <div className="line toolbar">
            <h2>医院名录</h2>
            <span aria-live="polite">
              共 <b>{formatCount(d.total)}</b> 条记录
            </span>
            <label className="sort">
              <select
                aria-label="排序"
                value={p.sort || ''}
                onChange={(e) => change({ sort: e.target.value })}
              >
                <option value="">默认排序</option>
                <option value="new">日期降序</option>
                <option value="name">名称排序</option>
              </select>
              <ChevronDown size={15} />
            </label>
            <div className="views">
              {[List, LayoutGrid].map((Icon, i) => (
                <button
                  key={i}
                  aria-label={i ? '网格视图' : '列表视图'}
                  aria-pressed={grid === !!i}
                  onClick={() =>
                    change({ view: i ? 'grid' : '', page: p.page })
                  }
                >
                  <Icon size={18} />
                </button>
              ))}
            </div>
          </div>
          {['q', 'city', 'province', 'kind', 'tag', 'source'].some(
            (k) => p[k],
          ) && (
            <div className="chips">
              {['q', 'city', 'province', 'kind', 'tag', 'source'].map(
                (k) =>
                  p[k] && (
                    <button key={k} onClick={() => change({ [k]: '' })}>
                      {p[k]}
                      <X size={14} />
                    </button>
                  ),
              )}
              <button onClick={reset}>清空筛选</button>
            </div>
          )}
          <div className={'records ' + (grid ? 'tiles' : '')}>
            {d.items.map((r, i) => {
              const place = [...new Set([r.city || r.province, r.district])]
                .filter(Boolean)
                .join(' ');
              return (
                <article className="record" key={r.id}>
                  <Building index={i} />
                  <div className="summary">
                    <div className="record-title">
                      <h3>
                        <Link prefetch={false} href={'/merchants/' + r.id}>
                          {r.name}
                        </Link>
                      </h3>
                      <span>{r.kind}</span>
                      {r.tags.slice(0, 2).map((t) => (
                        <span key={t}>{t}</span>
                      ))}
                    </div>
                    <p title={r.address}>
                      <MapPin size={15} />
                      {[place, r.address].filter(Boolean).join(' · ') ||
                        '地址待补充'}
                    </p>
                    <div className="evidence">
                      <Link
                        prefetch={false}
                        href={'/merchants/' + r.id + '#sources'}
                      >
                        <Link2 size={15} />
                        来源：
                        {r.sources.map((s) => sourceNames[s] || s).join('、')}
                      </Link>
                      <span>
                        <Clock3 size={14} />
                        {formatDate(r.asOf).replaceAll('/', '-')}
                      </span>
                    </div>
                  </div>
                  <Favorite id={r.id} name={r.name} />
                  <ChevronRight className="forward" size={19} />
                </article>
              );
            })}
          </div>
          {!d.total ? (
            <div className="blank">
              <Search size={28} />
              <h3>未找到相关医院</h3>
              <p>试试更短的关键词，或减少筛选条件。</p>
              <button onClick={reset}>
                查看全部医院 <ArrowRight size={16} />
              </button>
            </div>
          ) : (
            <>
              <nav className="pager">
                {d.page > 1 && (
                  <Link
                    aria-label="上一页"
                    href={url({ page: String(d.page - 1) }) + '#results'}
                  >
                    <ChevronLeft size={16} />
                  </Link>
                )}
                {Array.from(
                  { length: Math.min(5, d.pages) },
                  (_, i) => first + i,
                ).map((n) => (
                  <Link
                    aria-current={n === d.page ? 'page' : undefined}
                    href={url({ page: String(n) }) + '#results'}
                    key={n}
                  >
                    {n}
                  </Link>
                ))}
                {d.page < d.pages && (
                  <Link
                    aria-label="下一页"
                    href={url({ page: String(d.page + 1) }) + '#results'}
                  >
                    <ChevronRight size={16} />
                  </Link>
                )}
              </nav>
              <p className="disclaimer">
                同一机构可能有多条记录。服务标签来自公开资料，具体接诊安排请向医院确认。
              </p>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
