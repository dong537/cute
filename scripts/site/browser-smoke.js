async page => {
  const results = [];
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  function check(value, message) { if (!value) throw new Error(message); }
  for (const site of [{kind:'pet',port:3000,count:'100,907'}, {kind:'funeral',port:3001,count:'2,191'}]) {
    const base = 'http://127.0.0.1:' + site.port;
    await page.setViewportSize({width:1440,height:1000});
    const response = await page.goto(base);
    check(response.status() === 200, 'Home must return 200');
    check((await page.locator('.snapshot-note').innerText()).includes(site.count), 'Real merchant count must render');
    check(await page.locator('.merchant-row').count() === 20, 'First page must contain 20 records');
    check((await page.locator('meta[name="robots"]').getAttribute('content')).includes('noindex'), 'Unreviewed site must stay noindex');
    await page.keyboard.press('Tab');
    check((await page.locator(':focus').innerText()).includes('跳到主要内容'), 'Keyboard skip link must be first');
    await page.evaluate(() => { document.activeElement.blur(); window.scrollTo(0,0); });
    const firstLink = page.locator('.merchant-row h3 a').first();
    const detailPath = await firstLink.getAttribute('href');
    const name = await firstLink.innerText();
    for (const width of [320,375,768,1024,1440]) {
      await page.setViewportSize({width,height:900});
      const bounds = await page.evaluate(() => ({width:innerWidth,scroll:document.documentElement.scrollWidth}));
      check(bounds.scroll <= bounds.width + 1, site.kind + ' home overflow ' + width);
    }
    await page.setViewportSize({width:375,height:900});
    await page.evaluate(() => window.scrollTo(0,0));
    await page.screenshot({path:'output/playwright/' + site.kind + '-home-mobile-final.png'});
    await page.setViewportSize({width:1440,height:1000});
    await page.evaluate(() => window.scrollTo(0,0));
    await page.screenshot({path:'output/playwright/' + site.kind + '-home-desktop-final.png'});
    const form = page.getByRole('search', {name:'商家检索'});
    await form.getByRole('searchbox').fill(site.kind === 'pet' ? '宠物' : '陵园');
    await form.getByLabel('地区', {exact:true}).selectOption(site.kind === 'pet' ? '四川省' : '辽宁省');
    await form.getByRole('button', {name:'查找商家'}).click();
    await page.waitForURL(url => url.searchParams.has('province'));
    check(new URL(page.url()).searchParams.has('province'), 'Filter must be represented in URL');
    check(await page.locator('.merchant-row').count() > 0, 'Combined search must produce real results');
    if (await page.getByRole('link', {name:'下一页',exact:true}).count()) {
      await page.getByRole('link', {name:'下一页',exact:true}).click();
      await page.waitForURL(url => url.searchParams.get('page') === '2');
      check(new URL(page.url()).searchParams.get('page') === '2', 'Pagination must retain filter');
      check(new URL(page.url()).searchParams.has('q'), 'Pagination must retain query');
    }
    await page.goto(base + detailPath);
    check((await page.getByRole('heading',{level:1}).innerText()) === name, 'Detail identity must match list');
    check(await page.locator('.source-list a').count() > 0, 'Detail must expose real sources');
    await page.getByRole('link',{name:'阅读资料文章',exact:true}).click();
    await page.waitForURL(url => url.pathname.startsWith('/articles/'));
    await page.getByRole('heading',{name:'文中事实与对应出处',exact:true}).waitFor({state:'visible'});
    check(page.url().includes('/articles/'), 'Every merchant must have article route');
    check(await page.getByRole('heading',{name:'联系前核对事项',exact:true}).count() === 1, 'Article must include contact checklist');
    check(await page.getByRole('heading',{name:'文中事实与对应出处',exact:true}).count() === 1, 'Article must expose field-level evidence');
    check(await page.locator('.claim-list > div').count() > 0, 'Article must contain merchant-specific facts');
    for (const width of [320,375,768,1024,1440]) {
      await page.setViewportSize({width,height:900});
      const bounds = await page.evaluate(() => ({width:innerWidth,scroll:document.documentElement.scrollWidth}));
      check(bounds.scroll <= bounds.width + 1, site.kind + ' article overflow ' + width);
    }
    await page.setViewportSize({width:375,height:900});
    await page.evaluate(() => window.scrollTo(0,0));
    await page.screenshot({path:'output/playwright/' + site.kind + '-article-mobile-final.png'});
    await page.setViewportSize({width:1440,height:1000});
    await page.evaluate(() => window.scrollTo(0,0));
    await page.screenshot({path:'output/playwright/' + site.kind + '-article-desktop-final.png'});
    await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
    const enlarged = await page.evaluate(() => ({width:innerWidth,scroll:document.documentElement.scrollWidth}));
    check(enlarged.scroll <= enlarged.width + 1, site.kind + ' 200% rendering overflow');
    await page.screenshot({path:'output/playwright/' + site.kind + '-article-200percent-final.png'});
    await page.evaluate(() => { document.documentElement.style.zoom = ''; });
    await page.goto(base + '/?q=__no_such_merchant_20261129__');
    check(await page.getByRole('heading',{name:'没有找到匹配的商家',exact:true}).count() === 1, 'No-result recovery must render');
    const missing = await page.goto(base + '/merchants/not-a-valid-id');
    check(missing.status() === 404, 'Malformed merchant must return 404');
    const absent = await page.goto(base + '/merchants/' + site.kind + '_' + '0'.repeat(24));
    check(absent.status() === 404, 'Unknown valid ID must return 404');
    for (const route of ['/regions','/methodology']) check((await page.goto(base + route)).status() === 200, 'Route failed ' + route);
    if (site.kind === 'funeral') {
      await page.goto(base + '/products');
      check(await page.locator('.product-row').count() === 24, 'Products must paginate 24 records');
      await page.getByRole('link',{name:'下一页产品',exact:true}).click();
      await page.waitForURL(url => url.searchParams.get('page') === '2');
      check(new URL(page.url()).searchParams.get('page') === '2', 'Product pagination failed');
      await page.goto(base + '/news');
      check(await page.locator('.news-list > li').count() === 30, 'News must paginate 30 records');
      const source = await page.locator('.news-list h2 a').first().getAttribute('href');
      check(!source.includes('category-'), 'News title must link to article, not discovery list');
      await page.setViewportSize({width:375,height:900});
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'News mobile overflow');
      await page.screenshot({path:'output/playwright/funeral-news-mobile-final.png'});
    }
    results.push({kind:site.kind,passed:true,merchantCount:site.count,viewports:[320,375,768,1024,1440],zoomCheck:'CSS 200% rendering',detailPath});
  }
  check(runtimeErrors.length === 0, JSON.stringify(runtimeErrors));
  return {results,runtimeErrors};
}
