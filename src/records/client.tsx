'use client';
import Link from 'next/link';
import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import {
  Heart,
  Plus,
  Check,
  GitCompareArrows,
  MapPin,
  ChevronDown,
  Copy as CopySymbol,
  X,
  ArrowRight,
} from 'lucide-react';
import type { Summary } from './data';
import { formatDate } from '@/components/display';
type State = {
  saved: Summary[];
  compare: Summary[];
  history: Summary[];
  checks: string[];
};
const empty: State = {
    saved: [],
    compare: [],
    history: [],
    checks: [],
  },
  key = 'vet-records-1';
function subscribe(fn: () => void) {
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
}
function snapshot() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function state(raw: string | null): State {
  try {
    return raw ? { ...empty, ...JSON.parse(raw) } : empty;
  } catch {
    return empty;
  }
}
function useData() {
  return state(useSyncExternalStore(subscribe, snapshot, () => null));
}
function save(next: Partial<State>) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify({ ...state(snapshot()), ...next }),
    );
    window.dispatchEvent(new Event('storage'));
    return true;
  } catch {
    alert('本地存储不可用');
    return false;
  }
}
export function City({
  city,
  cities,
  page, articleId, category,
}: {
  city: string;
  cities: [string, number][];
  page: 'doctors' | 'hospitals' | 'learn'; category?: string; articleId?: string;
}) {
  const base = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/?page=' + page + (articleId ? '&id=' + encodeURIComponent(articleId) : '') + (category ? '&category=' + encodeURIComponent(category) : '');
  const ref = useRef<HTMLDialogElement>(null),
    [q, set] = useState('');
  return (
    <>
      <button className="city" onClick={() => ref.current?.showModal()}>
        <MapPin size={16} />
        {city || '全国'}
        <ChevronDown size={14} />
      </button>
      <dialog ref={ref}>
        <div className="stack">
          <div className="flexrow">
            <h2>选择城市</h2>
            <button
              className="fav"
              aria-label="关闭"
              onClick={() => ref.current?.close()}
            >
              <X />
            </button>
          </div>
          <input
            value={q}
            onChange={(e) => set(e.target.value)}
            placeholder="输入城市名"
          />
          <div className="city-options">
            <a href={base}>全国</a>
            {cities
              .filter(([v]) => v.includes(q.trim()))
              .map(([v, n]) => (
                <a
                  key={v}
                  href={base+'&city=' + encodeURIComponent(v)}
                >
                  {v} <small>{n} 条医院记录</small>
                </a>
              ))}
          </div>
        </div>
      </dialog>
    </>
  );
}
export function CompareLink() {
  const { compare } = useData();
  return (
    <Link className="comparelink" href="/?page=compare">
      <GitCompareArrows size={18} />
      对比{compare.length > 0 && <b>{compare.length}</b>}
    </Link>
  );
}
export function Actions({
  row,
  heart = false,
}: {
  row: Summary;
  heart?: boolean;
}) {
  const k = heart ? 'saved' : 'compare',
    list = useData()[k],
    active = list.some((x) => x.id === row.id);
  function toggle() {
    if (!active && !heart && list.length >= 3) {
      alert('最多对比三家，请先在对比页移除一家。');
      return;
    }
    save({
      [k]: active ? list.filter((x) => x.id !== row.id) : [row, ...list],
    });
  }
  return heart ? (
    <button
      className={'fav ' + (active ? 'liked' : '')}
      aria-pressed={active}
      aria-label={active ? '取消收藏' : '收藏医院'}
      onClick={toggle}
    >
      <Heart size={19} fill={active ? 'currentColor' : 'none'} />
    </button>
  ) : (
    <button className={'outline ' + (active ? 'chosen' : '')} onClick={toggle}>
      {active ? <Check size={15} /> : <Plus size={15} />}
      {active ? '已加入对比' : '加入对比'}
    </button>
  );
}
export function Copy({ text }: { text: string }) {
  const [done, set] = useState(false);
  return (
    <button
      className="link"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set(true);
          setTimeout(() => set(false), 2000);
        } catch {
          prompt('复制内容', text);
        }
      }}
    >
      <CopyIcon />
      {done ? '已复制' : '复制地址'}
    </button>
  );
}
function CopyIcon() {
  return <CopySymbol size={14} />;
}
export function RecordVisit({ row }: { row: Summary }) {
  useEffect(() => {
    const old = state(snapshot());
    save({
      history: [row, ...old.history.filter((x) => x.id !== row.id)].slice(
        0,
        15,
      ),
    });
  }, [row.id]);
  return null;
}
export function GuideChecklist({ checklist }: { checklist: string[] }) {
  const {checks} = useData();
  const tasks = checklist.slice(2);
  const done = tasks.filter(t=>checks.includes(t)).length;
  return <section className="panel stack guide-list">
    <div className="head">
      <h3>就诊准备清单</h3>
      <span className="badge" aria-live="polite">{done === tasks.length ? '已完成' : '已核对'} {done}/{tasks.length}</span>
    </div>
    <progress aria-label="清单完成进度" value={done} max={tasks.length}/>
    {tasks.map(t=>
      <label key={t}>
        <input type="checkbox" checked={checks.includes(t)}
          onChange={e=>save({checks:e.target.checked ? [...checks,t] : checks.filter(v=>v!==t)})}/>
        <span>{t}</span>
      </label>
    )}
    <div className="head">
      <small>勾选进度保存在本机浏览器</small>
      <button disabled={!done} onClick={()=>save({checks:checks.filter(t=>!tasks.includes(t))})}>重置清单</button>
    </div>
  </section>;
}

export function Personal({ mode }: { mode: string }) {
  const s = useData(),
    [tab, set] = useState('收藏医院');
  const rows =
    mode === 'compare' ? s.compare : tab === '收藏医院' ? s.saved : s.history;
  const fields: [string, (x: Summary) => string][] = [
    ['地址', (x) => x.place],
    ['公开营业时间', (x) => x.hours],
    ['资料关键词', (x) => x.tags.join('、')],
    ['来源平台', (x) => x.sources],
    ['采集日期', (x) => formatDate(x.date)],
  ];
  return (
    <div className="stack">
      {mode === 'mine' && (
        <div className="tags">
          {['收藏医院', '浏览历史'].map((t) => (
            <button
              key={t}
              className={'outline ' + (t === tab ? 'chosen' : '')}
              onClick={() => set(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {mode === 'compare' ? (
        <>
          <p>最多同时对比 3 家医院。</p>
          {rows.length > 0 && (
            <div className="panel scroll">
              <table>
                <thead>
                  <tr>
                    <th>资料项</th>
                    {rows.map((x) => (
                      <th key={x.id}>
                        <Link href={'/merchants/' + x.id}>{x.name}</Link>
                        <button
                          className="source"
                          onClick={() =>
                            save({ compare: rows.filter((y) => x.id !== y.id) })
                          }
                        >
                          移除
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fields.map(([label, fn]) => (
                    <tr key={label}>
                      <th>{label}</th>
                      {rows.map((x) => (
                        <td key={x.id}>{fn(x) || '暂无记录'}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        rows.map((x) => (
          <div key={x.id} className="panel flexrow">
            <Link href={'/merchants/' + x.id}>{x.name}</Link>
            <Actions row={x} />
            <Actions row={x} heart />
          </div>
        ))
      )}
      {!rows.length && (
          <div className="panel">
            暂无{mode === 'compare' ? '对比医院' : tab}，可从医院列表选择。
          </div>
        )}
      <Link className="link" href="/?page=hospitals">
        前往医院列表 <ArrowRight size={15} />
      </Link>
    </div>
  );
}
