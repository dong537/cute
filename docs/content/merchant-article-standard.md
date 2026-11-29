# 商家与机构资料文章规范

版本：`2026-11-29-v2`。适用于宠物与殡葬两个信源目录的全部商家、机构资料文章。

## 使用的 Skill 与真实工作方式

已读取本地 `seo-content` Skill **2.5.0** 及其 E-E-A-T 参考，来源为 `~/.agents/skills/seo-content/SKILL.md` 和 `~/.agents/skills/claude-seo-runtime/skills/seo/references/eeat-framework.md`。

Skill 是本地内容工作规范，不是独立可调用的文章模型或评分服务。构建器将其中的 Who / How / Why 与来源归属原则编成规则，**每个商家和机构都会经过 `projectMerchant → articleClaims → makeArticle`**。本轮未逐条调用外部 LLM、专业审核员或事实核验 API，不称为“每商家独立调用模型”或“全部通过 E-E-A-T”。

E-E-A-T 用于约束可信内容，不是 Google 排名分数。本项目不生成分数、假专家、虚构实地体验、推荐排名、许可证有效性或医疗效果结论，也不为凑字数扩写来源缺失的内容。

## Source of Truth 与数据流

清洗后的冻结 JSONL 是输入事实及归属的唯一来源。构建器读取字段的 `value/source_site/source_url`，执行公开隐私过滤，再写公开目录及详情分片；不会读取来源描述全文来改写转载。原始清洗输入保持不变。

```text
冻结清洗 JSONL
  → 公开字段投影与隐私过滤
  → 字段值与原字段证据精确匹配
  → claims + 类型相关核对事项 + 内容规则记录
  → 商家详情 article / 完整来源索引
  → 前端逐事实显示出处与未审核状态
```

现有详情接口保持不变，`article` 在原字段上增加三个字段；检索目录额外增加 `services: string[]`，其值必须与详情 `services` 完全一致。具体文章结构：

```ts
type Source = { site: string; url: string };
type MerchantArticle = {
  title: string;
  lead: string;
  sections: Array<{ heading: string; paragraphs: string[] }>;
  reviewStatus: 'not_human_reviewed';
  dataAsOf: string;
  contentPolicy: {
    skill: 'seo-content';
    version: '2.5.0';
    framework: 'E-E-A-T';
    policyRevision: '2026-11-29-v2';
    generationMode: 'evidence_rules';
    humanReviewed: false;
  };
  claims: Array<{ label: string; value: string; sources: Source[] }>;
  checks: {
    hasIdentity: boolean;
    hasTraceableFacts: boolean;
    hasDataDate: boolean;
    hasSpecificChecklist: boolean;
  };
};
```

`contentPolicy` 留作数据与维护记录，页面不必向普通读者展示 Skill 名称、生成模式等内部术语。读者需要看到的是来源、事实、整理方式、数据日期和审核状态。

## Who / How / Why

每篇导语用一句真实说明披露：**本站资料整理流程依据所列来源自动整理，供联系前核对；尚未人工审核。**

- Who：明确为本站自动整理流程；没有编造具名作者或专业审阅人。
- How：说明根据所列第三方来源整理，在事实清单中提供逐字段出处，保留真实采集日期。
- Why：帮助读者核对机构、地点、服务范围和联系前待确认事项。页面不作排名或以目录内容替代就医、采购和殡葬决策。

这些披露不等于亲历经验、专家资历或来源独立可信。文章继续明确未独立核验当前经营、服务能力及许可有效性。

## 逐事实来源规则

| Claim 标签 | 值的来源 | 出处归属 |
| --- | --- | --- |
| 机构或商家名称 | 主表 `name` | 仅使用名称与公开主表名称相同的 `source_records` 中安全的 `source_url/merchant_url/record_url/final_url` |
| 来源地区 | 首个 `regions` 的省市区 | 只引用同一地区对象自己的 `source_site/source_url` |
| 地址 | `addresses` | 精确匹配该字段过滤后值的证据对象 |
| 分类 | `categories` | 同上 |
| 服务标签 | `services` | 同上 |
| 营业时间 | `hours` | 同上 |
| 经营范围 | 殡葬 `business_scopes`；宠物 `facts` 的经营/业务范围 | 仅引用对应范围字段 |
| 登记日期 | 殡葬 `registered_dates`；宠物 `facts` 的成立/注册/登记日期 | 仅引用对应日期字段 |
| 注册资本 | 殡葬 `registered_capitals`；宠物 `facts` 的注册资本 | 仅引用对应资本字段 |

没有该字段的安全证据 URL 时，保留 `sources: []`。全站 `source_urls` 或其他字段的来源不能代替本字段证据。每条 claim 的所有来源必须同时列入详情 `sourceEvidence`，便于页面统一编号、跳转和核对。

字段值经过隐私过滤与长度限制。若原公开文本超出该字段长度限制，claim 标签增加 `（节选）`；经营范围正文同时注明“节选”。截断片段不能写成完整经营范围或据此证明服务能力。相同过滤后值的多个真实字段来源可以合并，来源仅表明“此来源如此陈述”，不代表独立验证。

不输出原始 `source_records`、完整第三方描述、个人寄养隔离记录、电话邮箱、法人/联系人、坐标和原图链接。字段内部可能混入的联系方式、本机路径与危险 URL 继续经过现有公开投影过滤；`claims` 不另开绕过过滤的通路。

## 类型相关核对事项

每篇都有固定标题 **联系前核对事项**，在当前来源能判定类型时写与本类决策有关的问题；未能判定时提供通用核对事项，并将 `hasSpecificChecklist` 设为 `false`。

| 类型 | 核对内容 |
| --- | --- |
| 宠物医院 | 接诊时间、动物种类、当日夜间安排、人员与执业资料、费用与票据；不提供诊断治疗指导 |
| 宠物寄养 | 入住与接回、住宿照护、交接和异常通知、收费取消及签约主体 |
| 宠物店铺 | 零售规格、库存价格、退换；洗护预约、交接、实际服务项目、收款售后 |
| 宠物善终 | 接运、交接、处理场所与承办主体、服务方式、返回物凭证、明细及书面约定 |
| 殡葬设施 | 运营主体、接待地点、承办项目、适用资料、合同票据；涉及墓位/格位时核对期限、维护费和当地要求 |
| 明确的殡葬用品商家 | 材质规格、样品、供应主体、起订定制、交期验收、税运费及售后资料 |
| 明确的殡葬礼仪服务商家 | 承办主体、承接项目、履约地点时段、额外收费、合同票据、交接退改 |
| 无法细分的目录对象 | 经营主体、服务/商品范围、地点、费用、合同和售后；不推断专长 |

核对问题是建议向对方询问的事项，不是断言对方已经具备资质或提供某项服务。分类来自公开标签，不把名称中的宣传语转成事实。

殡葬设施类型只接受明确种类（如陵园、公墓、殡仪馆、骨灰堂）；`cemetery` 映射为公墓。`民政局审批`、`合法经营性公墓` 等审批/合法性陈述不直接用作公开类型，缺少明确种类时回落为“殡葬机构”，保留输入原值供后续核对。

## checks 的精确定义

- `hasIdentity = Boolean(detail.id && detail.name)`，ID 在投影前已通过行业和格式校验；不表示完成工商身份核验。
- `hasTraceableFacts = claims.some(claim => claim.sources.length > 0)`，只表示至少一条事实具有对应公开来源，不表示全部字段有来源或事实已核实。
- `hasDataDate = Boolean(detail.asOf)`，`asOf` 由有效 `collected_at` 取真实最大时间并转 ISO；无有效日期为空字符串，不使用构建时间补齐。
- `hasSpecificChecklist`：宠物四类已识别服务、殡葬 `facility` 或殡葬商家经营/分类/服务中有明确用品或礼仪服务关键词时为真，其余为假；同时必须存在非空的“联系前核对事项”章节。

这些布尔值是可检查的内容条件，不是 E-E-A-T 得分、资质证明或自动上线许可。所有文章仍为 `not_human_reviewed`，manifest 保持 `humanReviewCompleted=false`、`defaultIndexable=false`；是否发布可索引正文需另外完成审核流程。

## 资讯及目录的相邻数据约定

资讯 `sourceUrls` 首项优先选择原始 `source_records` 中 `page_kind=detail`、`record_type=article`、标题相同记录的安全原文详情 URL，再补其他来源。不通过 URL 拼接猜原文地址，不把排序后的分类列表当原文。

已知中国来源的无时区完整发布时间标准化为 `YYYY-MM-DDTHH:mm:ss+08:00`，纯日期保留 `YYYY-MM-DD`，原有显式时区保留；无法判定来源时区的完整时间不以开发机或部署服务器时区猜测。未知/格式无效为 `null`。这样服务器 UTC 或本地时区变化不会把资讯发布时间误移到次日。

来源展示名称以原核验资料为据：`mxttx` 为墓讯通，`yzgmw` 为殡仪用品网。目录的 `services` 与详情共用同一过滤值，支持按实际服务标签检索。

## 行为测试与重建要求

测试命令：

```powershell
node --test scripts/site/test/build-data.test.mjs
node --check scripts/site/build-data.mjs
```

新增行为测试先出现 RED，再实现到 GREEN，覆盖内容规则记录、Who/How/Why 透明披露、字段级出处隔离、无证据/无日期时的真实布尔值、七类核对清单、截断节选及出处索引、审批陈述分类、检索服务字段、资讯原文优先级与显式中国时区。原有清洗隐私、原子发布、输入不变、产品关系和坏输入测试继续保留。

此版本更改公开文章和目录数据契约，现有旧快照必须由主任务重建后执行全量结构/来源/隐私审计及页面验证；仅修改构建器不代表已有文章已经更新。本文件不宣称全量重建、人工逐家审核或浏览器验证已经完成。
