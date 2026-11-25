# 中国宠物垂直网站限量采集

参考 C:\Users\Lenovo\Desktop\edu\scripts\jiaoyubao 的命令行、限速、状态记录和导出结构。本脚本用于编辑或 AI 信源库的**小样本研究**，不是可直接商用或对外提供 API 的商家数据库。

## 范围和数据流

公开站点的 robots.txt → 同站白名单 URL → 少量列表/详情页 → data/pet-sources/observations.jsonl → export.csv。只提取商家候选和文章标题、摘要等元数据，不保存正文、评论正文或图片。默认每站最多访问 1 个入口页和 1 个详情页；可把每站内容页上限调到 5，访问间隔不得低于 2 秒。

第三方页面是观察记录的来源，不是商家身份、营业状态、价格、资质或医疗内容的权威来源。每条记录保留 source_site、source_url、fetched_at、merchant_url 或 target_url、字段原值和 verified=false、license_verified=false。地址截断或仅提示去别处查询时，address 为 null，原文放在 address_hint。来源评分保留在 rating_text，不转换成已核实评分。空值保持 null。

state.json 记录每页状态和阻断原因；queue.json 只保存同站、符合路径白名单的待抓详情 URL；observations.jsonl 是追加的页面观察；export.csv 是按来源和记录标识去重的衍生文件，可能仍有同一商家的列表/详情两条记录。CSV 对可能被 Excel 解释为公式的文本加前缀处理。运行数据默认位于仓库的 data/pet-sources/，已被 Git 忽略。没有数据库、在线 API、后台授权或定时调度。

## 本机限量试采结果

2026-11-25（北京时间）按每站最多 2 个内容页试采。下表是不同隔离输出目录的样本结果，计数是页面观察，不代表唯一商家或文章总量。

| 站点 ID | 类型 | 样本观察 | 说明 |
| --- | --- | ---: | --- |
| bagong | 寄养商家 | 12 | 列表有截断地址；详情本次无新增字段 |
| achong | 宠物医院 | 16 | 15 条列表、1 条详情；同一家可能重复 |
| mengchong | 宠物商家 | 1 | 详情页 |
| apwol | 宠物善终商家 | 1 | 部分地址只给提示，电话缺失 |
| chongwunet | 品牌内容 | 1 | 宣传内容，不等于本地商家 |
| chongso | 养宠问答 | 26 | 25 条列表链接、1 条详情摘要 |
| boqii | 养宠知识 | 25 | 只保留列表文章链接，不抓文章详情 |
| moguvet | 宠医内容 | 0 | 入口返回 HTTP 403，停止该站 |
| petdr | 宠医内容 | 1 | 文章详情元数据 |
| chongwu365 | 养宠内容 | 1 | 文章详情元数据 |
| petdian | 行业资讯 | 1 | 文章详情元数据 |

以上只是技术可达性与字段抽取试验。内容准确性、商家经营状态、版权授权、可供 AI 商用引用或 API 再分发的权利都**尚未核验**。尤其健康问答和药品内容不能直接作为诊疗或推荐依据。

## 使用

本机使用 Node.js 24.12.0 验证。在仓库根目录安装依赖并执行：

~~~powershell
cd scripts/pet-sources
npm ci
node --test
cd ../..
node scripts/pet-sources/collect.mjs discover --sites bagong,achong --max-pages 2 --delay 2000
node scripts/pet-sources/collect.mjs crawl --sites bagong,achong --limit 2 --delay 2000
node scripts/pet-sources/collect.mjs stats
node scripts/pet-sources/collect.mjs export
~~~

本机若 npm 命令被其他可执行文件遮蔽，可改用 C:\Program Files\nodejs\npm.cmd。用 --out 指定独立输出目录；--sites 接受逗号分隔的站点 ID；--refresh 会重新抓入口并追加观察，导出时按记录键取最新值。crawl 只处理 discover 生成的队列，默认最多各站 1 个详情，--limit 可进一步限制本次访问数。

遇到 robots.txt 不可用或不允许、HTTP 400/401/403/429、验证码页时记录阻断并停止该站，不使用代理、登录态或绕过措施。其他网络或解析错误写入 state.json，需人工检查。部署为持续采集或用于对外商用前，须逐站核验站点协议、授权、字段质量、去重、商家认领和更新周期。

## 商家目录扩量采集

用户确认的扩量目标是公开商家及其详情，不包含百科文章。merchant-full.mjs 支持八公、爱宠网、萌宠网和动物星球，使用已公开的目录页或 sitemap 发现商家详情 URL；每个站点的 URL 路径由 merchant-adapters.mjs 明确限定。详情页的可见字段保存为页面观察，个人寄养者标记为 personal_or_unverified；导出时清除这类记录的住址、电话、描述、相册与详情事实，不作为已核实商家推荐。不会下载图片、复制评论正文、解码隐藏联系方式或绕过阻断。

~~~powershell
node scripts/pet-sources/merchant-full.mjs sync --phase lists --max-requests 500 --out data/pet-sources/merchant-full-20261125
node scripts/pet-sources/merchant-full.mjs sync --phase details --max-requests 10000 --export-on-exit --out data/pet-sources/merchant-full-20261125
node scripts/pet-sources/merchant-full.mjs status --out data/pet-sources/merchant-full-20261125
node scripts/pet-sources/merchant-full.mjs export --out data/pet-sources/merchant-full-20261125
~~~

sync 的请求上限是**每次运行**的硬预算；同一个输出目录下重复执行默认跳过已完成页面，继续待处理页面。需要重抓某个时间前已完成的页面时，可加 --refresh-before 2026-11-25T12:00:00+08:00；时间须为带时区的 ISO 时间，--phase lists 只刷新列表与 sitemap，--phase details 只刷新详情，--phase all 则刷新两类。每次运行每个 URL 最多访问一次。内容有变化时追加新的观察并以更新的非空详情字段更新导出；原页面不再出现的字段仍需人工核查，不能把旧值自动视为当前事实。--sites 可只跑某个站点，--per-site-limit 可限制单站本次请求，--delay 最低为 2000 毫秒，并遵守站点较慢的 Crawl-delay。错误页默认不自动重试；需人工确认后显式添加 --retry-errors。HTTP 403/429、验证码或 robots.txt 不可用的站点不会自动恢复；robots 禁止的单页仅阻断该页。

queue.jsonl 是持久 URL 队列，pages.jsonl 是逐页状态事件，observations.jsonl 保存带来源的原始观察；export 生成按站点及商家 URL 合并的 merchants.jsonl 和 merchants.csv。--export-on-exit 在本次 sync 结束后自动更新导出。status 同时显示列表页、详情页的待处理/完成/错误/阻断计数。public_fields.detail_facts 保存页面可见的商家标签与原值；评分、工商与平台核验文字均是第三方页面陈述，不等于已核实。页面 JSON-LD 的 url 指向信源平台商家详情，不能称为商家官网。

2026-11-25 已核查的候选范围包括八公北京约 546 家与上海 1 家、爱宠医院详情 2308 个 URL、萌宠店铺 1629 个 URL、宠物医院 2181 个 URL、宠物购买商家 1 个 URL、动物星球 provider 详情 203 个 URL，合计 6869 个候选商家记录；实际可抓数量以 status 和导出为准。队列耗尽只表示**目前已枚举的路径处理完毕**。八公成都路径会错误展示北京商家，萌宠部分地区目录异常，不能据此宣称全国或全站绝对完整；覆盖证据见 docs/research/pet-merchant-coverage-2026-11-25.md。商用/API 使用前须另行核实授权与商家信息。

### 2026-11-25 实际运行结果

输出目录 data/pet-sources/merchant-full-20261125 的全部已发现 URL 已处理，merchants.jsonl / merchants.csv 导出 6869 条按「站点 + 商家 URL」去重的来源记录：八公 547、爱宠 2308、萌宠 3811、动物星球 203。爱宠、萌宠、动物星球的商家详情任务全部完成；八公 1045 个详情任务中 996 完成、48 个个人寄养主页的模板未被当前详情解析器识别、1 个服务页返回 404。这 49 个失败任务均有列表或服务页观察，但没有相应的完整详情字段。49 条个人或身份未明的寄养记录在导出时清除住址、电话、描述、相册和详情事实。final-status.json 保存最终逐站状态；原始观察与抓取事件分别保留在 observations.jsonl 和 pages.jsonl。原始观察用于内部审计，可能包含后来才识别为个人寄养者的列表地址，不得直接对外提供。来源记录不等于已核验的独立实体；同一家商家跨站可能重复。
