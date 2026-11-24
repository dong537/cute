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
