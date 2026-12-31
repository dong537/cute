import Link from 'next/link';
import { HomeSearch } from '@/records/home-search';
import {
  Search,
  ChevronRight,
  Siren,
  BookOpen,
  Stethoscope,
  Scale,
  UserRound,
} from 'lucide-react';
import { records, queryRows } from '@/records/data';
import { Shell, Card, nav, url } from '@/records/shared';
import { redirect } from 'next/navigation';
import { scenes } from '@/records/scenes';
import { Personal } from '@/records/client';
import { formatCount, sourceNames } from '@/components/display';

import { getManifest } from '@/lib/directory';
import { formatDate } from '@/components/display';
import { articleLinks } from '@/records/related';
import { doctorPage } from '@/records/doctors';
import { DoctorDirectory } from '@/records/doctor-directory';
import { Experience } from '@/records/experience';
import { articles } from '@/records/editorial';
import { listPublishedArticles } from '@/lib/article-submissions';
import type { Metadata } from 'next';
import Image from 'next/image';
import { pageMetadata } from '@/lib/seo';
type Query = Record<string, string>;
export function generateMetadata(): Metadata {
  return pageMetadata({
    title: '宠医信源 · 全国宠物医院目录',
    description: '按地区查找宠物医院，查看公开资料、营业时间与原始出处，并核对信息采集时间。',
    path: '/',
    indexable: true,
  });
}
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const p: Query = Object.fromEntries(
    Object.entries(await searchParams).filter(
      ([, v]) => typeof v === 'string' && v,
    ),
  );
  const stories = articles();
  const data = await records(),
    page = p.page || 'home',
    city =
      p.city && p.city !== '全国'
        ? data.cities.find(([v]) => v === p.city || v === p.city + '市')?.[0] ||
          p.city
        : '';
  if (page === 'learn' && p.id) {
    const knowledgeHref = stories.find(story => story.id === p.id)?.href;
    if (knowledgeHref) redirect(knowledgeHref);
  }
  if (page === 'guide') {
    const scene = scenes.find(s => s.id === p.scene);
    redirect(url({page:'learn', category:'就诊指南', city, id:scene ? 'guide-'+scene.id : ''}));
  }
  if (page === 'cost') {
    const clinic = data.byId.get(p.hospital);
    redirect(clinic ? '/merchants/'+clinic.id+'#charges' : url({page:'hospitals',city}));
  }
  if (page === 'doctors') {
    const filters = {...p, city};
    return <Shell page={page} city={city}>
      <div className="frame sub">
        <Link className="back" href="/">← 首页</Link>
        <h1>查医生</h1>
        <DoctorDirectory key={JSON.stringify(filters)} p={filters} result={await doctorPage(filters)} />
      </div>
    </Shell>;
  }
  if (page === 'learn') {
    const related = p.id ? await articleLinks({...p, city}) : undefined;
    const scope = related?.city ?? city;
    const publishedEducation = await listPublishedArticles(1, 8, 'education');
    return <Shell page={page} city={scope} articleId={p.id} category={p.category}>
      <div className="frame sub">
        <Link className="back" href="/">← 首页</Link>
        <h1>知识科普</h1>
        {publishedEducation.articles.length > 0 && <section className="panel stack published-education" aria-labelledby="published-education-heading">
          <div className="head"><h2 id="published-education-heading">投稿科普</h2><Link href="/submissions?category=education">全部投稿科普 →</Link></div>
          {publishedEducation.articles.map(article => <div key={article.id} className="published-education-row">
            <Link className="link" href={`/submissions/${article.id}`} data-published-article={article.id}>{article.title}</Link>
            <p>{article.summary}</p>
          </div>)}
        </section>}
        <Experience key={JSON.stringify(p)} p={{...p, city:scope}} related={related} entries={stories} />
      </div>
    </Shell>;
  }
  const filters = {page:'hospitals', province:p.province, city, area:p.area, q:p.q, tag:p.tag, sort:p.sort};
  const result = page === 'home' || ['sources', 'compare', 'mine'].includes(page)
    ? null
    : queryRows(data.rows, { ...filters, n:p.n });
  const find = (fields: Query = {}) =>
    url({ page: 'hospitals', city, ...fields });
  const titles: Query = {
    ...Object.fromEntries(nav),
    compare: '医院对比',
    mine: '我的',
    doctors: '查医生',
  };
  const searchForm = (result: ReturnType<typeof queryRows>) => (
    <form className="searchbox" action={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/'}>
      <input type="hidden" name="page" value="hospitals" />
      {Object.entries({tag:p.tag, province:result.province, city:result.city, area:result.area, sort:p.sort})
        .map(([name,value])=>value && <input key={name} type="hidden" name={name} value={value}/>)}
      <Search size={20} />
      <input
        type="search"
        key={p.q || ''}
        aria-label="搜索医院"
        name="q"
        placeholder="搜索医院名称、地区、商圈或服务关键词"
        defaultValue={p.q}
      />
      <button className="primary">搜索</button>
    </form>
  );
  async function home() {
    const quick = [
      {
        label: '急诊线索',
        sub: '核对夜间接诊',
        icon: Siren,
        path: find({ tag: '急诊' }),
      },
      {
        label: '按服务找',
        sub: '筛选资料标签',
        icon: Stethoscope,
        path: find() + '#filters',
      },
      {
        label: '查医生',
        sub: '按科室找医生',
        icon: UserRound,
        path: url({page:'doctors',city}),
      },
      {
        label: '医院对比',
        sub: '多维度看差异',
        icon: Scale,
        path: '/?page=compare',
      },
      {
        label: '知识科普',
        sub: '养宠与就诊指南',
        icon: BookOpen,
        path: '/learn',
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
              sizes="(max-width: 660px) 39vw, (max-width: 900px) 42vw, 47vw"
              alt=""
              loading="eager"
              fetchPriority="high"
            />
            <div className="hero-text">
              <h1>{city || '全国'}宠物医院<em>公开资料目录</em></h1>
              <p>收录 {formatCount(data.rows.length)} 条医院资料 · 可查看原始信源</p>
              <HomeSearch city={city}/>
            </div>
          </div>
        </section>
        <div className="frame home">
          <div className="quick panel">
            {quick.map(({ label, sub, icon: Icon, path }, i) => (
              <Link key={label} href={path} prefetch={false}>
                <span className={'tile tone' + [4, 0, 1, 3, 2][i]}>
                  <Icon />
                </span>
                <div>
                  <b>{label}</b>
                  <small>{sub}</small>
                </div>
              </Link>
            ))}
          </div>
          <div className="columns">
            <section>
              <div className="head">
                <h2>{city || '全国'}医院档案</h2>
                <Link href={find()}>
                  全部医院
                  <ChevronRight size={16} />
                </Link>
              </div>
              <div className="stack">
                {(city ? data.rows.filter(row => row.city === city) : data.rows).slice(0, 5).map((x) => (
                  <Card row={x} key={x.id} />
                ))}
              </div>
            </section>
            <aside className="stack">
              <div className="panel">
                <div className="head">
                  <h2>知识科普</h2>
                  <Link href="/learn" aria-label="浏览全部宠物健康科普文章">
                    浏览全部科普文章
                    <ChevronRight size={15} />
                  </Link>
                </div>
                {stories.slice(0, 4).map((t) => (
                  <Link
                    key={t.id}
                    href={t.href || url({page:'learn', id:t.id, city})}
                    className="price-row"
                    prefetch={false}
                  >
                    {t.title}
                    <ChevronRight size={14} />
                  </Link>
                ))}
              </div>
              <div className="panel">
                <div className="head">
                  <h2>按城市浏览</h2>
                </div>
                {data.cities.slice(0, 7).map(([c, n]) => (
                  <Link className="price-row" key={c} href={find({ city: c })} prefetch={false}>
                    {c}
                    <b>{formatCount(n)} 条</b>
                    <ChevronRight size={14} />
                  </Link>
                ))}
              </div>
              <div className="panel stack">
                <h3>公开资料覆盖</h3>
                <p>
                  {formatCount(data.hours)} 条记录列出完整时段，
                  {formatCount(data.extra)}{' '}
                  条有补充资料。信息较完整的记录优先展示，顺序不代表推荐。
                </p>
                <Link className="link" href="/methodology" prefetch={false}>
                  查看信源说明 →
                </Link>
              </div>
            </aside>
          </div>
          <section className="home-guide" aria-labelledby="directory-guide-heading">
            <div>
              <h2 id="directory-guide-heading">怎样使用宠物医院目录</h2>
              <p>
                宠医信源按地区整理宠物医院公开资料。你可以按省份、城市、区县和服务标签筛选，也可以搜索医院名称、商圈或资料关键词。每条档案把机构名称、地址、营业时段、服务标签和来源入口放在一起，方便先缩小查找范围，再打开原始页面核对。首页展示的是来源记录数量，不能直接理解为去重后的在营医院数量。
              </p>
              <p>
                目录内容来自第三方平台公开页面，来源覆盖范围和字段完整程度会随平台变化。不同来源可能重复收录同一院区，也可能因搬迁、停业或页面维护延迟留下过期资料。未提供的字段会保持缺失；服务标签和列表排序用于帮助查找，不表示医疗质量、诊疗能力或本站推荐。<Link href="/methodology#about">了解宠医信源及资料整理方式</Link>。
              </p>
            </div>
            <div>
              <h2>到院前需要核对什么</h2>
              <p>
                找到机构后，请打开详情页并对照其中的原始资料来源。出发前应直接向医院确认地址、当前营业时间、夜间接诊安排、医生排班和收费，因为公开页面可能没有及时更新。筛选标签来自公开资料文本，不能替代对当前服务范围的确认；页面列出的资料日期也不代表商家在该日期之后没有发生变化。
              </p>
              <p>
                宠物出现症状、需要用药或面临急救时，请咨询执业兽医并依据具体情况就诊，不要只凭目录或科普文章作出诊断。科普内容用于一般知识了解，并附有参考资料供继续查阅。<Link href="/methodology#verification">查看资料核对与纠错说明</Link>，了解怎样比对原始来源以及本站当前提供的核对方式。
              </p>
            </div>
          </section>
        </div>
      </>
    );
  }
  function directory(result: ReturnType<typeof queryRows>) {
    const { items, n, pages, total, areas, province, city, cities, area, provinces } = result;
    const list = (fields: Query) => url({ ...filters, province, city, area, ...fields });
    const row = (label: string, field: 'province'|'city'|'area'|'tag', selected: string,
      options: [string, number?][], hint = '') => {
      const clear: Query = field === 'province' ? {city:'',area:''} : field === 'city' ? {area:''} : {};
      const choices: [string, number?][] = field === 'city' && city && city === province ? options : [[''], ...options];
      return <div className="region-row" role="group" aria-label={label}>
        <b>{label}</b>
        <div className="tags">
          {choices.map(([value,count])=>{
            const active = value === selected;
            const title = field === 'province' ? value.replace(/(壮族|回族|维吾尔)?自治区$|[省市]$/,'') : value;
            return <Link key={value} className={active?'selected':''}
              aria-current={active?'true':undefined} scroll={false} prefetch={false}
              href={list({...clear,[field]:value})}>
              {title || '全部'}{count != null && <span>{count}</span>}
            </Link>;
          })}
          {hint && <small>{hint}</small>}
        </div>
      </div>;
    };
    return (
      <div className="stack">
        <div className="panel stack" id="filters">
          {searchForm(result)}
          <div className="region-options">
            {row('省份','province',province,provinces.map(name=>[name]))}
            {row('城市','city',city,cities.map(([name])=>[name]),province?'':'请先选择省份')}
            {row('区县','area',area,areas,city ? (areas.length ? '' : '暂无区县资料') : '请先选择城市')}
            {row('服务','tag',p.tag || '',data.tags.map(([name])=>[name]))}
          </div>
        </div>
        <div className="head">
          <b aria-live="polite">
            {[province,city!==province && city,area].filter(Boolean).join(' · ') || '全国'} · {formatCount(total)} 条记录
          </b>
          <div className="tags">
          {p.q && <Link className="outline chosen" href={list({q:''})}>{p.q} ×</Link>}
          {p.tag && <Link className="outline chosen" href={list({tag:''})}>{p.tag} ×</Link>}
          <Link className="link" href={find({city:''})}>重置筛选</Link>
          <Link href={list({ sort: p.sort ? '' : 'new' })}>
            {p.sort ? '按信息丰富度' : '按采集日期'} ↓
          </Link>
          </div>
        </div>
        <small>
          服务标签来自公开资料，接诊范围和营业时间请向医院确认。
        </small>
        <div className="cards">
          {items.map((x) => (
            <Card row={x} key={x.id} />
          ))}
        </div>
        {!total && (
          <div className="panel empty">
            <Search size={28}/><h3>没有匹配的医院</h3><p>请更换关键词或放宽地区和服务条件。</p><Link className="link" href={find({city:''})}>清空筛选</Link>
          </div>
        )}
        {pages > 1 && (
          <div className="pages">
            {n > 1 && <Link href={list({ n: String(n - 1) })} prefetch={false}>上一页</Link>}
            {Array.from(
              { length: Math.min(pages, 5) },
              (_, i) => Math.max(1, Math.min(n - 2, pages - 4)) + i,
            ).map((i) => (
              <Link
                className={i === n ? 'outline chosen' : 'outline'}
                key={i}
                href={list({ n: String(i) })}
                prefetch={false}
              >
                {i}
              </Link>
            ))}
            {n < pages && <Link href={list({ n: String(n + 1) })} prefetch={false}>下一页</Link>}
          </div>
        )}
      </div>
    );
  }
  async function sources() {
    return (
      <div className="stack">
        <div className="panel stack">
          <h2>资料截至 {formatDate((await getManifest()).asOf)}</h2>
          <p>
            公开目录中有 {formatCount(data.rows.length)}{' '}
            条归类为宠物医院的记录。不同来源可能记录了同一家机构，部分记录也可能有误或过期。
          </p>
          {data.sources.map(([t, n]) => (
            <div className="head" key={t}>
              {sourceNames[t]}
              <b>{formatCount(n)} 条来源关联</b>
            </div>
          ))}
        </div>
        <div className="panel stack">
          <h2>如何理解补充信息</h2>
          <p>
            仅当平台、原始页面链接和标准化后的机构名称均一致时，才从较早的快照补充商圈、登记和平台评价。各平台评分口径不同，不合并评分，也不用于排序。
          </p>
          <p>
            “24小时”筛选要求营业时间明确列出全天，其他服务标签来自原文关键词。营业时间、急诊安排和资质请向实际机构确认。发现错误时，可在档案中复制纠错草稿。
          </p>
        </div>
      </div>
    );
  }
  return (
    <Shell page={page} city={page === 'hospitals' ? result?.city : city}>
      {page === 'home' ? (
        await home()
      ) : (
        <div className="frame sub">
          <Link className="back" href="/">
            ← 首页
          </Link>
          <h1>{titles[page] || '找医院'}</h1>
          {page === 'sources' ? (
            await sources()
          ) : ['compare', 'mine'].includes(page) ? (
            <>
              {page === 'mine' && <Experience p={p} />}
              <Personal mode={page} />
            </>
          ) : (
            result && directory(result)
          )}
        </div>
      )}
    </Shell>
  );
}
