'use client';
import { useState, useSyncExternalStore } from 'react';
import { SavedDoctors } from './doctor-directory';
import Link from 'next/link';
import {
  Search,
  Bookmark,
  ChevronRight,
  Clock3,
  Flame,
  ArrowUpRight,
} from 'lucide-react';
import {
  hospitals,
  staff,
} from '@/prototype/model';
import { GuideChecklist } from './client';
import { scenes, sceneForArticle } from './scenes';
import { RelatedClinics } from './article-resources';
import type { ArticleLinks } from './related';
import { sections, stories } from './learn-data';
type Params = Record<string, string>;
type StoryEntry = Pick<typeof stories[number], 'id' | 'category' | 'title' | 'tag' | 'paragraphs' | 'date'> & {
  href?: string;
  source?: string;
  heat?: number;
};
type State = {
  saved: number[];
  books: string[];
};
const defaults: State = {
  saved: [],
  books: [],
};
const store = 'pet-owner-journey-1';
function read() {
  try {
    return localStorage.getItem(store);
  } catch {
    return null;
  }
}
function subscribe(fn: () => void) {
  window.addEventListener('storage', fn);
  return () => window.removeEventListener('storage', fn);
}
function decode(raw: string | null): State {
  try {
    return { ...defaults, ...JSON.parse(raw || '{}') };
  } catch {
    return defaults;
  }
}
function save(change: Partial<State>) {
  try {
    localStorage.setItem(
      store,
      JSON.stringify({ ...decode(read()), ...change }),
    );
    window.dispatchEvent(new Event('storage'));
    return true;
  } catch {
    alert('当前浏览器无法保存，请检查本地存储设置。');
    return false;
  }
}
function toggle<T>(items: T[], item: T) {
  return items.includes(item)
    ? items.filter((x) => x !== item)
    : [...items, item];
}
function route(page: string, p: Params = {}) {
  return (
    '/?' +
    new URLSearchParams(Object.entries({ ...p, page }).filter(([, v]) => v))
  );
}
function SearchBox({
  value,
  change,
  hint,
}: {
  value: string;
  change: (q: string) => void;
  hint: string;
}) {
  return (
    <div className="searchbox">
      <Search size={19} />
      <input
        type="search"
        aria-label={hint}
        placeholder={hint}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </div>
  );
}
export function Experience({ p, related, entries = stories, standalone = false }: { p: Params; entries?:StoryEntry[]; related?: ArticleLinks; standalone?: boolean }) {
  const s = decode(useSyncExternalStore(subscribe, read, () => null));
  const page = p.page;
  if (page === 'mine')
    return (
      <div className="stack personal-demo">
        <div className="head">
          <h2>医生收藏</h2>
          <Link className="link" href={route('learn',{saved:'1',city:p.city || ''})}>
            科普收藏（{s.books.length}）
          </Link>
        </div>
        <SavedDoctors />
        {s.saved.length > 0 && (
          <details className="panel">
            <summary>旧版演示医生收藏（{s.saved.length}）</summary>
            {s.saved.map(id => staff[id] && (
              <div key={id} className="head">
                <Link href={route('doctor', {id:String(id),city:hospitals[staff[id].hospital].city}).replace('/?', '/demo?')}>
                  {staff[id].name} · {hospitals[staff[id].hospital].name}
                </Link>
                <button onClick={()=>save({saved:toggle(s.saved,id)})}>取消收藏</button>
              </div>
            ))}
          </details>
        )}
        <h2>医院收藏与浏览历史</h2>
      </div>
    );
  return <Learn stories={entries} p={p} s={s} related={related} standalone={standalone} />;
}
function LongArticle({ paragraphs, headingLevel = 3 }: { paragraphs: string[]; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  const sourceLine = /^\[(\d+)\] (.+) (https:\/\/\S+)$/;
  const references = new Map<string, { title: string; url: string }>();
  for (const line of paragraphs.join('\n').split(/\r?\n/)) {
    const match = line.match(sourceLine);
    if (match) references.set(match[1], { title: match[2], url: match[3] });
  }
  function cite(text: string) {
    return text.split(/(\[\d+\]|【\d+】)/).map((part, i) => {
      const ref = i % 2 ? references.get(part.slice(1, -1)) : undefined;
      return ref ? <sup key={i}><a className="citation" href={ref.url} target="_blank"
        rel="noopener noreferrer" title={ref.title} aria-label={`参考资料${part} ${ref.title}（新标签页）`}>{part}</a></sup> : part;
    });
  }
  return <>
    <p className="soft">{cite(paragraphs[0])}</p>
    {paragraphs.slice(1).map((text, index) => (
      <section key={index}>
        {text.split(/\r?\n\s*\n/).map((block, i) => {
          if (block.startsWith('## ')) return <Heading key={i}>{block.slice(3)}</Heading>;
          const source = block.match(sourceLine);
          if (source) return <p key={i}><a className="link" href={source[3]} target="_blank" rel="noopener noreferrer">[{source[1]}] {source[2]} ↗</a></p>;
          return <p key={i}>{cite(block)}</p>;
        })}
      </section>
    ))}
  </>;
}
function Learn({ p, s, related, stories, standalone }: { stories:StoryEntry[]; p: Params; s: State; related?: ArticleLinks; standalone: boolean }) {
  const [q, search] = useState(p.q || '');
  const article = stories.find((t) => t.id === p.id);
  const guide = scenes.find(s => 'guide-'+s.id === article?.id);
  const link = (opts: Params = {}) =>
    route('learn', {
      city: p.city || '',
      category: p.category || '',
      q,
      saved: p.saved || '',
      view: p.view || '',
      ...opts,
    });
  const results = stories.filter(
    (t) =>
      (!p.category || p.category === t.category) &&
      (!p.saved || s.books.includes(t.id)) &&
      [t.title, t.tag, t.category, ...t.paragraphs, ...(scenes.find(s=>'guide-'+s.id===t.id)?.checklist ?? [])]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  function star(id: string) {
    const liked = s.books.includes(id);
    return (
      <button
        className="outline"
        aria-pressed={liked}
        onClick={() => save({ books: toggle(s.books, id) })}
      >
        <Bookmark size={16} fill={liked ? 'currentColor' : 'none'} />
        {liked ? '取消收藏' : '收藏文章'}
      </button>
    );
  }
  function list(hot: boolean) {
    const rows = hot ? [...results].sort((a, b) => (b.heat ?? 0) - (a.heat ?? 0)) : results;
    return (
      <section className="panel reading">
        <div className="head">
          <h2>
            {hot ? <Flame size={21} /> : <Clock3 size={20} />}
            {hot ? '热门' : '最新'}
          </h2>
          {p.view ? (
            <Link href={link({ view: '' })}>返回双栏</Link>
          ) : (
            <Link href={link({ view: hot ? 'hot' : 'latest' })}>
              {hot ? '浏览更多热门科普' : '浏览更多最新科普'}
              <ChevronRight size={15} />
            </Link>
          )}
        </div>
        {rows.slice(0, p.view ? rows.length : 10).map((t, i) => (
          <Link key={t.id} href={t.href || link({ id: t.id })} className="story">
            {hot && <b>{i + 1}</b>}
            <span>{t.title}</span>
            <small>{t.tag}</small>
            <time>{t.date}</time>
          </Link>
        ))}
      </section>
    );
  }
  if (article)
    return (
      <div className="stack">
        <Link className="link" href={standalone ? '/learn' : link()}>
          ← 返回科普列表
        </Link>
        <div className="columns">
          <div className="stack">
          <article className="panel prosepet stack">
            <div className="head">
              <span className="badge">
                {article.category} · {article.tag}
              </span>
              {star(article.id)}
            </div>
            {standalone ? <h1>{article.title}</h1> : <h2>{article.title}</h2>}
            <small>宠医信源编辑整理{standalone ? '' : ` · ${article.date}`}</small>
            {standalone && <p className="soft">
              本文依据所列公开资料整理，仅供一般知识参考。具体健康问题请向执业兽医咨询。{' '}
              <Link className="link" href="/methodology">查看资料来源与整理方法</Link>
            </p>}
            {guide?.id === 'emergency' && <div className="sim-bar">模拟排班不能确认今晚是否有医生值班。请直接联系医院核实，无需等清单勾完再出发。</div>}
            {article.paragraphs[1]?.startsWith('## ') ? <LongArticle paragraphs={article.paragraphs} headingLevel={standalone ? 2 : 3} /> : article.paragraphs.map((t, i) => (
              <section key={i}>
                <h3>{['先看重点', '留意细节', '下一步怎么做'][i]}</h3>
                <p>{t}</p>
              </section>
            ))}
            {article.source && (
              <div className="soft">
                <a
                  className="link"
                  href={article.source}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  参考资料 · 康奈尔大学兽医学院 <ArrowUpRight size={15} />
                </a>
                <small>本文仅作一般知识介绍，具体情况请咨询执业兽医。</small>
              </div>
            )}
            {guide ? <GuideChecklist checklist={guide.checklist}/> :
              stories.some(t=>t.id==='guide-'+sceneForArticle(article.id)) && <Link className="link" href={link({id:'guide-'+sceneForArticle(article.id)})}>阅读相关就诊指南 →</Link>}
          </article>
          {related && <RelatedClinics data={related} schedule={!!guide && !related.urgent}/>}
          </div>
          <aside className="stack">
            <section className="panel stack">
            <h3>相关阅读</h3>
            {stories
              .filter(
                (t) => guide ? guide.articles.includes(t.id) : t.category === article.category && t.id !== article.id,
              )
              .map((t) => (
                <Link key={t.id} className="neighbor" href={t.href || link({ id: t.id })}>
                  {t.title}
                </Link>
              ))}
            <Link className="link" href={route('learn',{saved:'1',city:p.city || ''})}>
              我的收藏 →
            </Link>
            </section>
          </aside>
        </div>
      </div>
    );
  return (
    <div className="stack">
      <div className="panel learn-tools">
        <div className="tags">
          {['', ...sections].map((t) => (
            <Link
              key={t}
              className={(p.category || '') === t && !p.saved ? 'active' : ''}
              href={link({ category: t, saved: '', view: '' })}
            >
              {t || '全部'}
            </Link>
          ))}
          <Link
            className={p.saved ? 'active' : ''}
            href={link({ saved: '1', category: '', view: '' })}
          >
            收藏（{s.books.length}）
          </Link>
        </div>
        <SearchBox value={q} change={search} hint="搜索问题或关键词" />
      </div>
      {results.length ? (
        <div className={p.view ? 'stack' : 'cards'}>
          {p.view !== 'hot' && list(false)}
          {p.view !== 'latest' && list(true)}
        </div>
      ) : (
        <div className="empty panel">
          {p.saved && !q ? '还没有收藏文章' : '没有找到相关文章'}
          <Link className="link" href={route('learn',{city:p.city || ''})} onClick={() => search('')}>
            全部科普
          </Link>
        </div>
      )}
      <small>文章日期与热门顺序用于原型展示，未接入实时阅读统计。</small>
    </div>
  );
}
