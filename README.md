# 宠物信源目录

面向养宠人与编辑的公开宠物医院和服务信源目录。支持名称、地区、类型组合检索，20 条分页，医院档案、医生与排班信息、逐机构资料文章、事实对应来源和整理方法。使用 Next.js App Router、React、TypeScript、Tailwind CSS；正文和检索结果在服务端渲染。

## 本地运行

环境：Node.js 24 与 npm 10。依赖版本固定在 package-lock.json。

```powershell
npm ci
npm test
npm run typecheck
npm run build
npm run start -- --port 3000
```

打开终端输出的本地地址。开发时用 `npm run dev`。运行目录必须是本项目根目录。生产部署需要兼容 Node.js 的 Next.js 运行时，并包含 `data/published/` 与 `data/hospital-index.json.gz`。

## 数据与文章

- 清洗输入：`data/pet-sources/merchant-full-20261125/cleaned-20261129/`。原始完整输入保留在本地，不进入公开仓库。
- 公开快照：`data/published/`，包含 100,907 个商家候选对象、同数量档案与资料文章。来源对象不等于核实后的独立在营企业。
- 商家目录：`catalog.json.gz`；详情与文章：`merchants/{ID末两位}.json.gz`；清单：`manifest.json`。每篇文章有独立 `/articles/{id}` 地址，并持久化在对应商家分片。
- 文章应用 `seo-content` 2.5.0 的 E-E-A-T、Who/How/Why 规范，以程序逐条组织已有事实、逐字段出处、缺失说明与分类核对清单。生成模式为 `evidence_rules`，不是逐篇大模型 API 调用或人工审核；不会编造经历、专家身份、认证、评分和推荐。
- 私人寄养隔离表、电话邮箱、个人联系人、法定代表人、精确坐标、原始日志、来源介绍全文和来源文章全文均不进入公开投影。完整清洗数据没有被删改。
- 搜索索引按页面内容控制：首页、地区索引、整理方法页和已发布投稿可索引；搜索筛选状态、模拟医生页与待人工复核的自动资料文章保持 `noindex`。机构档案当前保留 `noindex`，因为页面包含模拟排班和费用内容。
- `NEXT_PUBLIC_SITE_URL` 设置 canonical、robots sitemap 地址和结构化数据的生产站点 origin，当前默认 `https://43.142.180.38`。更换生产域名时应同步配置该环境变量。`/robots.txt` 引用 `/sitemap.xml`，只列可索引页面，遵守单文件 50,000 URL 上限。

构建器不会覆盖既有目录。更新时生成到新目录，先验证再切换；保留旧目录用于回滚。冻结输入不可变，新的采集应使用新快照。

```powershell
node scripts/site/build-data.mjs --kind pet --input data/pet-sources/merchant-full-20261125/cleaned-20261129 --output data/published-next
node scripts/site/verify-data.mjs --root data/published-next --input data/pet-sources/merchant-full-20261125/cleaned-20261129 --builder scripts/site/build-data.mjs
```

已提交公开快照可直接用于运行；重新构建需要本地完整清洗输入。构建拒绝坏行、截断 JSONL、重复 ID 和断链关系；校验器独立检查数量、文章覆盖、输入哈希及隐私字段。内容规范见 [文章规范](docs/content/merchant-article-standard.md)，实现方案见 [架构蓝图](docs/architecture/source-sites-2026-11-29.md)。

## 路由

| 路由 | 用途 |
| --- | --- |
| `/` | GET 检索；参数 q、province、type、page |
| `/regions` | 地区索引 |
| `/merchants/{id}` | 商家档案及来源 |
| `/merchants/{id}/doctors/{doctorId}` | 医生公开资料 |
| `/articles/{id}` | 对应商家的资料文章 |
| `/submissions` | 投稿文章列表 |
| `/submissions/{id}` | 投稿正文、配图和关联商家 |
| `/medical-sources` | 宠物医疗信源目录 |
| `/methodology` | 数据范围、清洗方法和核对方法 |

本地爬虫位于 `scripts/pet-sources/`，与网站运行路径独立；网站不在请求过程中发起远程采集。

远程仓库原有的脱敏逐来源快照保留在 `datasets/pet-merchants/`，其字段和使用限制见该目录 README；它是较早的来源记录快照，不是本站当前清洗后的商家主表。

## 图片与发布范围

`public/directory-photo.jpg` 来自 Unsplash 图片地址 `https://images.unsplash.com/photo-1548199973-03cce0bbc87b`，用于宠物主题配图，页面明确不是商家实拍。本轮未核实摄影作者身份，未虚构署名；正式发布前可替换为自有授权素材。

本项目推送到用户指定的 `dong537/cute`。殡葬站是独立的本地项目，本轮不推送。测试与浏览器验收记录另见 `docs/verification/`。

## 生产部署与持续交付

项目包含 Ubuntu 部署脚本和 GitHub Actions 工作流。首次部署在服务器上以 root 运行 `deploy/bootstrap-ubuntu.sh`。当前生产工作流依赖服务器已有的 Caddy HTTPS 入口。GitHub Actions 只需配置 `DEPLOY_SSH_KEY`，值为部署用 SSH 私钥；服务器目标固定为 `ubuntu@43.142.180.38`。推送 `main` 后，工作流运行类型检查、测试、`npm run articles:verify` 和构建，再上传源码快照。服务器构建并切换 `cute.service`，随后验证本机 3000 端口的 release SHA、文章页面和机构关联。

工作流不会把私钥写入仓库。服务器的 SSH 用户必须具备无密码 `sudo` 权限，且部署公钥已写入该用户的 `~/.ssh/authorized_keys`。

同事用个人 fine-grained GitHub token 和发布 CLI 查找机构并提交稿件。工作流部署通过后，文章会出现在投稿列表和关联商家档案。稿件格式、凭证输入、发布命令和状态说明见 [GitHub 文章发布流程](docs/content/article-upload-api.md)。
