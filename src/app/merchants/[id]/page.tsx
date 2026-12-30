import { ClinicDirectory } from '@/records/visit';
import { publicClinic } from '@/records/visit-model';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  MapPin,
  Clock3,
  ShieldCheck,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Info,
} from 'lucide-react';
import { getMerchant } from '@/lib/directory';
import { listMerchantArticles } from '@/lib/article-submissions';
import { formatDate, sourceNames } from '@/components/display';
import { records, summarize, hoursStatus } from '@/records/data';
import { Shell, Logo, url } from '@/records/shared';
import { Actions, Copy, RecordVisit } from '@/records/client';
import { Correction } from '@/components/correction';
import { JsonLd } from '@/components/json-ld';
import { breadcrumbSchema, pageMetadata, robotsMetadata } from '@/lib/seo';
type Props = {
  params: Promise<{ id: string }>;
};
export async function generateMetadata({ params }: Props) {
  const id = (await params).id;
  const x = (await records()).byId.get(id);
  if (!x) return { title: '档案未收录', robots: robotsMetadata(false) };
  const place = [x.city || x.province, x.district].filter(Boolean).join(' · ');
  return pageMetadata({
    title: `${x.name}${place ? `（${place}）` : ''} · 营业时间与公开资料 | 宠医信源`,
    description: `${x.name}${place ? `（${place}）` : ''}的公开地址、营业时间线索与资料来源。就诊前请向机构核实。`,
    path: `/merchants/${encodeURIComponent(id)}`,
    indexable: true,
  });
}
function external(href: string, label: string) {
  return /^https?:\/\//i.test(href) ? (
    <a href={href} className="link" target="_blank" rel="noopener noreferrer">
      {label}
      <ArrowUpRight size={15} />
    </a>
  ) : null;
}
export default async function Profile({ params }: Props) {
  const { id } = await params,
    { rows, byId } = await records(),
    x = byId.get(id),
    m = await getMerchant(id);
  if (!x || !m) notFound();
  const articles = await listMerchantArticles(m.id);
  const r = summarize(x),
    area = [...new Set([x.province, x.city, x.district].filter(Boolean))].join(
      ' · ',
    );
  const related = x.city
    ? rows
        .filter(
          (y) =>
            y.city === x.city &&
            y.id !== id &&
            y.name !== x.name &&
            (!x.district || y.district === x.district) &&
            (!x.address || y.address !== x.address),
        )
        .slice(0, 4)
    : [];
  const local = url({ page: 'hospitals', city: x.city, area: x.district });
  const breadcrumb = [
    { name: '首页', path: '/' },
    { name: '地区目录', path: '/regions' },
    { name: x.name, path: `/merchants/${encodeURIComponent(id)}` },
  ];
  const facts = [
    ['营业时间原文', m.hours],
    ['来源分类', m.categories],
    ['列示服务', m.services],
    ['经营或许可范围', m.scopes],
    ['登记日期', m.registeredDates],
    ['注册资本', m.registeredCapitals],
  ] as const;
  const extra = x.extras;
  const groups = [
    [
      '登记与许可线索',
      [
        '企业名称',
        '登记状态',
        '资质名称',
        '发证机关',
        '发证日期',
        '诊疗范围',
        '业务范围',
      ],
    ],
    [
      '商圈与平台评价',
      [
        '商圈',
        '来源评分',
        '综合',
        '服务',
        '性价比',
        '评价数',
        '百度评分',
        '百度评论',
      ],
    ],
  ] as const;
  const questions = [
    x.conflict || x.tags.some((t) => ['24小时', '急诊'].includes(t))
      ? '资料中有夜间服务线索，今晚是否有对应医生值班？夜间入口在哪里？'
      : '具体接诊时间是否有变动？最晚几点可以挂号？',
    x.tags.includes('异宠')
      ? '是否接诊我的宠物品种？需要提前预约哪位医生？'
      : '这家分院接诊哪些动物？需要预约哪位医生？',
    x.tags.includes('手术')
      ? '手术报价是否包含检查、麻醉、耗材和术后复查？'
      : '基础挂号和检查如何收费？追加项目是否提前确认？',
  ];
  return (
    <Shell page="hospitals" city={x.city}>
      <div className="frame profile">
        <JsonLd value={breadcrumbSchema(breadcrumb)} />
        <RecordVisit row={r} />
        <nav className="crumb" aria-label="当前位置">
          <Link href={breadcrumb[0].path}>{breadcrumb[0].name}</Link> /{' '}
          <Link href={breadcrumb[1].path}>{breadcrumb[1].name}</Link> /{' '}
          <span aria-current="page">{x.name}</span>
        </nav>
        <section className="panel overview">
          <div className="intro">
            <Logo row={x} />
            <div className="grow">
              <div className="flexrow">
                <h1>{x.name}</h1>
                <Actions row={r} heart />
              </div>
              <div className="tags">
                {x.tags.map((t) => (
                  <Link
                    key={t}
                    className="badge"
                    href={url({ page: 'hospitals', city: x.city, tag: t })}
                  >
                    {t}
                  </Link>
                ))}
                <span className="stamp">
                  <CalendarDays size={14} />
                  资料采集于 {formatDate(x.asOf)}
                </span>
              </div>
            </div>
          </div>
          {x.edit?.info && <div className="notice">医院资料由本地编辑维护，原始记录可在下方信源中核对。</div>}
          {x.conflict && (
            <div className="notice">
              <Info size={16} />
              名称或分类提到全天服务，但营业时间仅列出部分时段。夜间出发前请确认接诊安排。
            </div>
          )}
          <div className="atglance">
            <div>
              <MapPin />
              <div>
                <small>公开地址 · {area || '地区未注明'}</small>
                <b>{(x.edit?.info ? x.address : m.addresses.join(' / ')) || '来源未列明'}</b>
                {x.address && <Copy text={r.place} />}
              </div>
            </div>
            <div>
              <Clock3 />
              <div>
                <small>营业时间 · 以院方确认为准</small>
                <b>{r.hours || '来源未列明'}</b>
                <a className="link" href="#check">
                  就诊前核对 →
                </a>
              </div>
            </div>
            <div>
              <ShieldCheck />
              <div>
                <small>{m.sourceEvidence.length} 条原始链接</small>
                <b>{r.sources}</b>
                <a className="link" href="#sources">
                  查看证据 →
                </a>
              </div>
            </div>
          </div>
          <div className="flexrow">
            <Actions row={r} />
            <a className="primary" href="#visit">
              查看出诊排班
            </a>
            <Correction
              id={id}
              name={x.name}
              urls={m.sourceEvidence.map((e) => e.url)}
            />
          </div>
        </section>
        <div className="profile-nav">
          {[
            ['visit', '医生与排班'],
            ['charges', '收费项目'],
            ['reading', '相关科普'],
            ...(articles.length ? [['published-articles', '投稿文章']] : []),
            ['facts', '基础资料'],
            ...(extra.length ? [['extra', '补充信息']] : []),
            ['check', '就诊核对'],
            ['sources', '原始信源'],
          ].map(([key, t]) => (
            <a href={'#' + key} key={key}>
              {t}
            </a>
          ))}
        </div>
        <div data-nosnippet=""><ClinicDirectory clinic={publicClinic(r,x.edit)} /></div>
        {articles.length > 0 && (
          <section className="panel stack" id="published-articles" aria-labelledby="published-articles-heading">
            <h2 id="published-articles-heading">投稿文章</h2>
            {articles.map((article) => (
              <div className="stack" key={article.id}>
                <small>{formatDate(article.publishedAt)}</small>
                <Link
                  className="link"
                  href={`/submissions/${article.id}`}
                  data-published-article={article.id}
                >
                  {article.title}
                </Link>
                <p>{article.summary}</p>
              </div>
            ))}
          </section>
        )}
        <div className="columns">
          <div className="stack">
            <section className="panel stack" id="facts">
              <h2>基础资料</h2>
              <p>
                {x.name}
                {area ? '的来源地区为' + area : '未标明所在地区'}。
                {x.tags.length
                  ? '公开记录中出现“' +
                    x.tags.join('”、“') +
                    '”等关键词，具体接诊项目仍需确认。'
                  : '来源未提供明确的专科信息。'}
              </p>
              <dl>
                {facts.map(
                  ([k, vs]) =>
                    vs.length > 0 && (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{vs.join('、')}</dd>
                      </div>
                    ),
                )}
              </dl>
              <div className="notice">
                <Info size={17} />
                公开分类和登记信息不能证明诊疗能力、当前经营状态或许可有效性。
              </div>
            </section>
            {extra.length > 0 && (
              <section id="extra" className="panel stack">
                <h2>补充信息</h2>
                {extra.map((e) => (
                  <div className="stack" key={e.url}>
                    {groups.map(([title, labels]) => {
                      const lines = e.facts.filter(([label]) =>
                        (labels as readonly string[]).includes(label),
                      );
                      return lines.length ? (
                        <div key={title}>
                          <h3>{title}</h3>
                          <dl>
                            {lines.map(([k, v], i) => (
                              <div key={i}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ) : null;
                    })}
                    <small>
                      {formatDate(e.date)} 采集于{' '}
                      {external(e.url, sourceNames[e.site])} ·
                      仅展示平台原始陈述，未独立核实。
                    </small>
                  </div>
                ))}
              </section>
            )}
            <section id="check" className="panel stack">
              <h2>联系分院时可以这样问</h2>
              {questions.map((q, i) => (
                <div className="question" key={q}>
                  <span>0{i + 1}</span>
                  {q}
                </div>
              ))}
            </section>
            <section id="sources" className="panel stack">
              <h2>原始信源与字段出处</h2>
              <p>
                展开记录核对来源如何描述这家机构。原网页内容可能已更新或失效。
              </p>
              {m.sourceEvidence.map(({ url: href, site }, i) => (
                <div className="evidence-box" key={href}>
                  <div className="head">
                    <b>
                      {i + 1}. {sourceNames[site] || site}
                    </b>
                    {external(href, '打开原始页面')}
                  </div>
                  <small>{href}</small>
                  <details open={i === 0}>
                    <summary>核对来源字段</summary>
                    {!m.article.claims.some((c) =>
                      c.sources.some((s) => s.url === href),
                    ) && <small>该页面为关联链接，未标注独立字段。</small>}
                    <dl>
                      {m.article.claims
                        .filter((c) => c.sources.some((s) => s.url === href))
                        .map((c, j) => (
                          <div key={j}>
                            <dt>{c.label}</dt>
                            <dd>{c.value}</dd>
                          </div>
                        ))}
                    </dl>
                  </details>
                </div>
              ))}
              <small>资料编号 · {x.id}</small>
            </section>
          </div>
          <aside className="stack">
            <section className="panel stack">
              <h3>资料核对</h3>
              {['地址', '营业时间', '医生排班', '项目价格', '资质有效性'].map(
                (t, i) => (
                  <div className="head" key={t}>
                    <span>{t}</span>
                    <span
                      className={
                        (i === 0 && x.address) ||
                        (i === 1 &&
                          !x.conflict &&
                          hoursStatus(m.hours) === '时段已列明')
                          ? 'has-info'
                          : 'pending'
                      }
                    >
                      {i === 1
                        ? x.conflict
                          ? '时段有差异'
                          : hoursStatus(m.hours)
                        : i === 0 && x.address
                          ? '有来源记录'
                          : i === 4
                            ? '待核验'
                            : '暂无公开记录'}
                    </span>
                  </div>
                ),
              )}
              <Link className="link" href="/?page=sources">
                了解信源和更新范围
                <ChevronRight size={14} />
              </Link>
            </section>
            {related.length > 0 && (
              <section className="panel stack">
                <h3>{x.district || x.city}其他医院</h3>
                {related.map((y) => (
                  <Link
                    className="neighbor"
                    key={y.id}
                    href={'/merchants/' + y.id}
                  >
                    <b>{y.name}</b>
                    <small>{y.address || y.district}</small>
                  </Link>
                ))}
                <Link className="link" href={local}>
                  查看同地区记录 →
                </Link>
              </section>
            )}
          </aside>
        </div>
      </div>
    </Shell>
  );
}
