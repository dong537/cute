async page => {
  // Open the application's home page first. Use ?smoke-site-origin=https://example.com to override the expected canonical origin.
  const startUrl = new URL(page.url());
  const appOrigin = startUrl.origin;
  const siteOrigin = new URL(startUrl.searchParams.get('smoke-site-origin') || 'https://43.142.180.38').origin;
  const basePath = startUrl.pathname.replace(/\/$/, '');
  const checks = [];
  const runtimeErrors = [];
  const viewports = [320, 375, 768, 1024, 1440];
  page.on('pageerror', error => runtimeErrors.push(error.message));

  function check(value, message) {
    if (!value) throw new Error(message);
  }

  function routeUrl(path, origin = appOrigin) {
    const url = new URL(basePath + path, origin);
    if (basePath && !/(?:\/|\.[a-z0-9]{1,8})$/i.test(url.pathname)) url.pathname += '/';
    return url.href;
  }

  function routePath(href) {
    const url = new URL(href, appOrigin);
    const path = url.pathname.slice(basePath.length).replace(/\/$/, '') || '/';
    return path + url.search;
  }

  function normalizedUrl(href) {
    return new URL(href).href.replace(/%[0-9a-f]{2}/gi, escape => escape.toUpperCase());
  }

  async function inspect(path, { canonical = path, indexable = true } = {}) {
    // Request HTML from the server independently of the interactive browser navigation.
    const response = await page.request.get(routeUrl(path), { headers: { 'User-Agent': 'Twitterbot/1.0' } });
    check(response.status() === 200, `${path}: expected HTTP 200, received ${response.status()}`);
    check(response.headers()['content-type']?.includes('text/html'), `${path}: expected HTML`);
    const metadata = await page.evaluate(html => {
      const document = new DOMParser().parseFromString(html, 'text/html');
      return {
        title: document.title.trim(),
        description: document.head.querySelector('meta[name="description"]')?.content.trim(),
        headings: [...document.body.querySelectorAll('h1')].map(heading => heading.textContent.trim()),
        canonicals: [...document.head.querySelectorAll('link[rel="canonical"]')].map(link => link.getAttribute('href')),
        robots: [...document.head.querySelectorAll('meta[name="robots"]')].map(tag => tag.content),
        schemas: [...document.querySelectorAll('script[type="application/ld+json"]')].map(script => JSON.parse(script.textContent)),
        firstProvince: document.querySelector('.region-grid a.region-link')?.getAttribute('href'),
        firstPost: document.querySelector('a[data-published-article]')?.getAttribute('href'),
        firstKnowledgeArticle: document.querySelector('.knowledge-list h2 a')?.getAttribute('href'),
      };
    }, await response.text());
    const noindex = /(?:^|[\s,])noindex(?:$|[\s,])/i;
    check(metadata.title && metadata.description, `${path}: missing HTML title or description`);
    check(metadata.headings.length === 1 && metadata.headings[0], `${path}: expected one server-rendered H1`);
    check(metadata.canonicals.length === 1 && normalizedUrl(metadata.canonicals[0]) === normalizedUrl(routeUrl(canonical, siteOrigin)),
      `${path}: unexpected canonical ${metadata.canonicals.join(', ')}`);
    check(metadata.robots.length === 1 && noindex.test(metadata.robots[0]) === !indexable,
      `${path}: unexpected robots directive ${metadata.robots.join(', ')}`);
    check(!indexable || !noindex.test(response.headers()['x-robots-tag'] || ''), `${path}: HTTP robots header blocks indexing`);
    checks.push({ path, indexable });
    return metadata;
  }

  function checkSchema(metadata, type, predicate) {
    check(metadata.schemas.some(schema => schema['@context'] === 'https://schema.org' && schema['@type'] === type && predicate(schema)),
      `${metadata.canonicals[0]}: missing or inconsistent ${type} schema`);
  }

  async function sitemap(path, type) {
    const response = await page.request.get(routeUrl(path));
    check(response.status() === 200, `${path}: sitemap request failed`);
    const entries = await page.evaluate(({ xml, type }) => {
      const document = new DOMParser().parseFromString(xml, 'application/xml');
      if (document.documentElement.localName !== type) return null;
      return [...document.getElementsByTagName('loc')].map(location => location.textContent.trim());
    }, { xml: await response.text(), type });
    check(entries?.length && entries.length <= 50_000, `${path}: invalid or empty ${type}`);
    const urls = entries.map(normalizedUrl);
    check(new Set(urls).size === urls.length, `${path}: duplicate URL entries`);
    check(urls.every(url => new URL(url).origin === siteOrigin), `${path}: URL outside canonical origin`);
    return urls;
  }

  async function checkViewports(path) {
    for (const width of viewports) {
      await page.setViewportSize({ width, height: 900 });
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
      check(fits, `${path}: horizontal overflow at ${width}px`);
    }
  }

  const home = await inspect('/');
  checkSchema(home, 'WebSite', schema => schema.url === routeUrl('/', siteOrigin) && schema.inLanguage === 'zh-CN');
  await inspect('/?utm_source=smoke', { canonical: '/' });
  const regions = await inspect('/regions');
  check(regions.firstProvince, 'Regions index must link to a named province');
  const provincePath = routePath(regions.firstProvince);
  const province = await inspect(provincePath);
  const provinceCanonical = normalizedUrl(routeUrl(provincePath, siteOrigin));
  const provinceName = decodeURIComponent(provincePath.split('/').at(-1));
  check(/\p{Script=Han}/u.test(provinceName) && province.headings[0].includes(provinceName),
    'Encoded province URL must render its matching Chinese name');
  checkSchema(province, 'BreadcrumbList', schema => normalizedUrl(schema.itemListElement?.at(-1)?.item) === provinceCanonical);
  checkSchema(province, 'CollectionPage', schema => normalizedUrl(schema.url) === provinceCanonical && schema.mainEntity?.numberOfItems > 0);
  await inspect('/methodology');

  const learning = await inspect('/learn');
  check(learning.firstKnowledgeArticle, 'Knowledge index must include a real article link');
  const knowledgePath = routePath(learning.firstKnowledgeArticle);
  checkSchema(learning, 'CollectionPage', schema => schema.url === routeUrl('/learn', siteOrigin) &&
    schema.mainEntity?.itemListElement?.some(item => item.url === routeUrl(knowledgePath, siteOrigin)));
  const knowledgeArticle = await inspect(knowledgePath);
  checkSchema(knowledgeArticle, 'Article', schema => schema.headline === knowledgeArticle.headings[0] &&
    schema.mainEntityOfPage === routeUrl(knowledgePath, siteOrigin) && schema.citation?.length > 0);
  checkSchema(knowledgeArticle, 'BreadcrumbList', schema => schema.itemListElement?.at(-1)?.item === routeUrl(knowledgePath, siteOrigin));

  await page.setViewportSize({ width: 1440, height: 1000 });
  const response = await page.goto(routeUrl('/'));
  check(response?.status() === 200, 'Home browser navigation failed');
  await checkViewports('/');
  const firstLink = page.locator('.hcard a.title').first();
  const merchantPath = routePath(await firstLink.getAttribute('href'));
  const merchantName = (await firstLink.innerText()).trim();
  const homeSearch = page.locator('.banner form');
  await homeSearch.getByRole('searchbox', { name: '找医院' }).fill('宠物');
  await homeSearch.getByRole('button', { name: '搜索' }).click();
  await page.waitForURL(url => url.searchParams.get('page') === 'hospitals' && url.searchParams.get('q') === '宠物');
  check(await page.locator('.cards .hcard').count() > 0, 'Hospital search must return results');
  await page.getByRole('group', { name: '省份', exact: true }).getByRole('link', { name: '四川', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('province') === '四川省');
  check(new URL(page.url()).searchParams.get('q') === '宠物', 'Province filter must retain the keyword');
  await page.getByRole('link', { name: '下一页', exact: true }).click();
  await page.waitForURL(url => url.searchParams.get('n') === '2');
  const filterPath = routePath(page.url());
  const filters = new URL(page.url()).searchParams;
  check(filters.get('province') === '四川省' && filters.get('q') === '宠物', 'Pagination must retain both filters');
  await inspect(filterPath, { canonical: '/', indexable: true });

  const merchant = await inspect(merchantPath);
  check(merchant.headings[0] === merchantName, 'Merchant detail must match the linked card');
  checkSchema(merchant, 'BreadcrumbList', schema => schema.itemListElement?.at(-1)?.item === routeUrl(merchantPath, siteOrigin));
  await page.goto(routeUrl(merchantPath));
  check(await page.locator('#sources a').count() > 0, 'Merchant detail must expose an original source');
  const doctorLink = page.locator('a.roster-row').first();
  const doctorPath = routePath(await doctorLink.getAttribute('href'));
  await inspect(doctorPath, { indexable: true });

  const articlePath = merchantPath.replace('/merchants/', '/articles/');
  const article = await inspect(articlePath);
  checkSchema(article, 'Article', schema => schema.headline === article.headings[0] &&
    schema.mainEntityOfPage === routeUrl(articlePath, siteOrigin) && schema.citation?.length > 0);
  await page.goto(routeUrl(articlePath));
  check(await page.locator('.claim-list > div').count() > 0, 'Merchant article must expose sourced claims');
  await checkViewports(articlePath);
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Article overflows at CSS 200% zoom');

  const noResults = '/?page=hospitals&q=__no_such_merchant_smoke__';
  await page.goto(routeUrl(noResults));
  check(await page.getByRole('heading', { name: '没有匹配的医院', exact: true }).count() === 1, 'No-result recovery must render');
  for (const path of ['/merchants/not-a-valid-id', '/merchants/pet_' + '0'.repeat(24)]) {
    check((await page.request.get(routeUrl(path))).status() === 404, `${path}: missing merchant must return 404`);
  }

  const submissions = await inspect('/submissions');
  await inspect('/medical-sources');
  await inspect('/demo');
  if (submissions.firstPost) {
    const path = routePath(submissions.firstPost);
    const submission = await inspect(path);
    checkSchema(submission, 'Article', schema => schema.headline === submission.headings[0] &&
      schema.mainEntityOfPage === routeUrl(path, siteOrigin));
  }

  const robots = await page.request.get(routeUrl('/robots.txt'));
  check(robots.status() === 200, 'robots.txt must return HTTP 200');
  const directives = (await robots.text()).split(/\r?\n/);
  check(directives.some(line => line.trim() === 'Sitemap: ' + routeUrl('/sitemap.xml', siteOrigin)), 'robots.txt must advertise the canonical sitemap');
  check(directives.some(line => /^Disallow:\s*\/admin\s*$/i.test(line)), 'robots.txt must exclude the admin route');
  const index = await sitemap('/sitemap.xml', 'sitemapindex');
  for (const kind of ['pages', 'merchants', 'articles']) {
    const path = `/sitemap-${kind}-1.xml`;
    check(index.includes(routeUrl(path, siteOrigin)), `${kind}: first sitemap must appear in the index`);
    const entries = await sitemap(path, 'urlset');
    if (kind === 'pages') {
      for (const route of ['/', '/demo', '/regions', provincePath, '/methodology', '/learn', '/submissions', '/medical-sources', knowledgePath]) {
        check(entries.includes(normalizedUrl(routeUrl(route, siteOrigin))), `${route}: public template missing from pages sitemap`);
      }
      for (const route of ['/submissions?category=merchant', '/submissions?category=education', '/submissions?category=consultation']) {
        check(entries.includes(normalizedUrl(routeUrl(route, siteOrigin))), `${route}: public article category missing from pages sitemap`);
      }
      check(!entries.includes(routeUrl(filterPath, siteOrigin)), 'Filtered search must stay out of the sitemap');
    } else {
      check(entries.every(url => new RegExp(`^/${kind}/pet_[a-f0-9]{24}$`).test(routePath(url))),
        `${path}: unexpected ${kind} URL`);
      await inspect(routePath(entries[0]));
    }
  }
  const submissionsSitemap = '/sitemap-submissions-1.xml';
  if (submissions.firstPost) {
    check(index.includes(routeUrl(submissionsSitemap, siteOrigin)), 'Published submissions sitemap must appear in the index');
    check((await sitemap(submissionsSitemap, 'urlset')).includes(routeUrl(routePath(submissions.firstPost), siteOrigin)),
      'Published submission must appear in its sitemap');
  }

  check(runtimeErrors.length === 0, JSON.stringify(runtimeErrors));
  return { checks, viewports, zoomCheck: 'CSS 200% rendering', sitemapCount: index.length, runtimeErrors };
}
