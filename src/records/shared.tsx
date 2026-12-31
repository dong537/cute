import Link from 'next/link';
import {
  Clock3,
  MapPin,
  ChevronRight,
  PawPrint,
  Hospital as ClinicIcon,
  Cat,
  Stethoscope,
  ShieldCheck,
  UserRound, Settings2,
} from 'lucide-react';
import { Actions, City, CompareLink } from './client';
import { records, summarize, type RecordRow } from './data';
export const nav = [
  ['home', '首页'],
  ['hospitals', '找医院'],
  ['doctors', '查医生'],
  ['learn', '知识科普'],
  ['sources', '信源中心'],
];
export function url(fields: Record<string, string>) {
  return (
    '/?' + new URLSearchParams(Object.entries(fields).filter(([, v]) => v))
  );
}
export async function Shell({
  children,
  page,
  city = '', articleId, category,
}: {
  children: React.ReactNode;
  page: string;
  city?: string; articleId?: string; category?: string;
}) {
  const { cities } = await records();
  return (
    <div className="proto public">
      <header>
        <div className="frame nav">
          <Link href="/" className="brandname">
            <img src={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/icon.svg'} width="38" height="38" alt="" />
            宠医信源
          </Link>
          <City city={city} cities={cities} page={page==='doctors'||page==='learn'?page:'hospitals'} articleId={articleId} category={category} />
          <nav aria-label="主导航">
            {nav.map(([k, t]) => (
              <Link
                aria-current={page===k?'page':undefined}
                className={page === k ? 'current' : ''}
                key={k}
                href={k === 'home' ? '/' : k === 'learn' ? '/learn' : k === 'sources' ? '/methodology' : url({ page: k, city })}
                prefetch={k === 'sources' ? false : undefined}
              >
                {t}
              </Link>
            ))}
          </nav>
          <CompareLink />
          <Link className="my" href="/?page=mine" prefetch={false}>
            <UserRound size={17} />
            我的
          </Link>
          {process.env.NODE_ENV==='development' && <Link className="admin-link" href="/admin" aria-label="后台管理"><Settings2 size={17}/><span>管理后台</span></Link>}
        </div>
      </header>
      <main>{children}</main>
      <footer className="frame">
        <b>宠医信源</b>
        第三方公开资料快照，可能存在重复或过期。出发前请与医院确认。
        <Link href="/submissions" prefetch={false}>投稿文章</Link>
        <Link href="/medical-sources" prefetch={false}>医疗信源</Link>
        <Link href="/regions" prefetch={false}>地区目录</Link>
        <Link href="/methodology#about" prefetch={false}>关于本站</Link>
        <Link href="/methodology#verification" prefetch={false}>资料核对与纠错</Link>
      </footer>
    </div>
  );
}
export function Logo({ row }: { row: RecordRow }) {
  const i = parseInt(row.id.slice(-2), 16) % 4,
    Icon = [PawPrint, ClinicIcon, Cat, Stethoscope][i];
  return (
    <span className={'clinic-logo tone' + i}>
      <Icon />
    </span>
  );
}
export function Card({ row: x }: { row: RecordRow }) {
  const r = summarize(x),
    href = '/merchants/' + x.id;
  return (
    <article className="hcard">
      <Logo row={x} />
      <div className="grow">
        <div className="flexrow">
          <Link className="title" href={href} prefetch={false}>
            {x.name}
          </Link>
          <Actions row={r} heart />
        </div>
        <div className="tags">
          {(x.tags.length
            ? x.tags
            : x.categories.length
              ? x.categories
              : ['宠物医院']
          )
            .slice(0, 4)
            .map((t) => (
              <span className={t === '急诊' ? 'urgent' : 'badge'} key={t}>
                {t}
              </span>
            ))}
        </div>
        <div className="meta">
          <MapPin size={14} />
          {r.place || '地址未列明'}
        </div>
        <div className="meta">
          <Clock3 size={14} />
          {r.hours || '时间未注明'}
        </div>
        <div className="footline">
          <Link className="source" href={href + '#sources'} prefetch={false}>
            <ShieldCheck size={15} />
            {r.sources}
          </Link>
          <Actions row={r} />
          <Link className="link" href={href} prefetch={false}>
            查看{x.name}医院档案
            <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
