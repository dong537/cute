# GitHub 文章发布流程

发布分支为 `main`。同事用本人的 GitHub fine-grained personal access token，通过仓库中的 CLI 将文章和图片提交到该分支，不需要人工内容审稿。草稿 `category` 只接受 `merchant`、`education`、`consultation`。AI 负责依据文章内容选出类别，发布工具只接受这三个明确值，不会靠关键词猜测。分类含糊时先请同事确认。商家文章唯一匹配时，发布器自动从 `main` 当前权威机构目录绑定稳定 ID；存在多个候选或无匹配时停止提交并要求同事补充或选择。仓库校验和部署工作流通过、服务器切换成功并通过文章及资源健康检查后，文章会进入相应类别列表和详情页。商家文章还会进入匹配机构档案。

## 凭证

在 GitHub 创建只选择 `dong537/cute` 的 fine-grained token。只需仓库权限 `Contents: Read and write` 和 GitHub 必需的 `Metadata: Read`。不要授予 Actions、Administration 或 Issues 权限。仓库分支规则仍适用于 token 用户，若规则不允许直接更新 `main`，发布会失败并报告 GitHub 拒绝。

Token 只在使用者自己的终端进程环境中短暂存在。不要放在草稿、receipt、命令行参数、URL、配置文件、浏览器存储、共享机器配置或服务器中。PowerShell 示例如下。

```powershell
$matchResult = node scripts/site/publish-article.mjs match --draft .\draft.json
$matchExitCode = $LASTEXITCODE
$matchResult | Write-Output
if ($matchExitCode -ne 0) { throw '机构匹配未唯一完成，请核对候选或补充信息后再提交' }
$token = Read-Host 'GitHub fine-grained token' -AsSecureString
try {
  $env:GH_TOKEN = [System.Net.NetworkCredential]::new('', $token).Password
  $receipt = node scripts/site/publish-article.mjs submit --draft .\draft.json
  $submitExitCode = $LASTEXITCODE
  if ($receipt) { $receipt | Set-Content .\article-receipt.json -Encoding utf8 }
  if ($submitExitCode -ne 0) { throw 'GitHub 提交未完成或需要核对发布回执' }
} finally {
  Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue
  $token.Dispose()
}
```

`submit` 在创建 Git 对象前通过 GitHub API 检查当前登录账号、目标仓库和 push 权限。商家文章会使用目标分支上的权威机构目录自动绑定唯一匹配的稳定 ID。可省略旧版 `--confirm <merchantId>` 参数；若仍提供，程序会校验它与目录匹配结果一致。遇到机构歧义或无匹配时停止写入，先运行 `match` 查看候选和差异。遇到认证、权限、限流、网络、冲突、仓库规则或提交结果不确定时，命令返回非零状态，不会输出成功状态。若返回 commit 未确认的 receipt，可用 `status` 只读核对。

## 草稿格式

草稿是 UTF-8 JSON。机构名称和地区都参与匹配。重名时命令返回机构 ID、地区、地址和机构页面相对 URL，选择后把稳定 ID 写入 `merchant.id` 并重跑匹配。默认最多显示 30 个候选，结果同时返回候选总数和是否截断；被截断时请补充城市、区县、机构 ID 或更具体地址后重新匹配。无匹配、歧义、字段不足或可选确认 ID 不一致时不会写入仓库。

```json
{
  "category": "merchant",
  "merchant": {
    "name": "机构目录中的名称",
    "region": {
      "province": "湖南省",
      "city": "长沙市",
      "district": "雨花区"
    }
  },
  "title": "文章标题",
  "summary": "简要摘要",
  "author": "作者或来源署名",
  "sections": [
    {
      "heading": "小节标题",
      "paragraphs": ["正文段落。", "另一个正文段落。"]
    }
  ],
  "images": [
    { "file": "images/photo.png", "alt": "配图说明" }
  ]
}
```

`merchant.id` 可在核对候选后补入。`merchant.address` 可用于精确匹配目录地址。地区至少提供省、市、区县之一。图片路径相对于草稿文件所在目录，只接受单帧 PNG、JPEG 和 WebP。最多 8 张，每张不超过 8 MiB，合计不超过 24 MiB。程序校验真实文件格式、解码结果、尺寸、相对路径、ALT 文本和哈希。正文按 schema 中定义的普通文本显示，页面会转义 HTML 字符。正文最长 40,000 个字符，单篇 JSON 不超过 512 KiB。

科普和咨询文章沿用相同的标题、摘要、作者、正文和图片字段，不填写 `merchant`。示例类别分别为 `education` 和 `consultation`。`match` 会校验文章结构和图片，然后返回不需要机构匹配的 ready 状态。历史草稿省略 `category` 时，只有包含 `merchant` 字段的草稿才兼容地按商家文章处理。

AI 投稿提示词可按项目内容与图片实际路径补充后使用：

```text
请把我提供的文章发布到 dong537/cute 的 main 分支，并等待线上验证完成。

先阅读 docs/content/article-upload-api.md。根据内容填写 category，必须为 merchant、education、consultation 之一。商家介绍、服务或门店相关内容归 merchant，面向读者的宠物知识归 education，回答读者具体问题或提供咨询答复的内容归 consultation。主题跨类且无法明确主旨时先停下，列出候选类别让我确认，不要猜。

按文档生成 UTF-8 JSON 草稿，正文拆成 sections，图片使用实际文件路径和准确 ALT 文本。merchant 类必须同时填写机构名称和所在地区，运行 match。唯一匹配时直接 submit，不需要人工内容审稿或手动复制机构 ID；多个候选时停下并列出候选 ID、地区和地址供我选择；没有候选时停下并说明缺少的信息。submit 会在当前 main 权威目录中重新匹配并绑定稳定 ID。education 和 consultation 不填写 merchant。

提交前运行 match，检查分类、必填项、图片校验和机构候选。唯一匹配时直接提交，多个候选或无匹配时停止并等我补充信息或选择机构。自动格式、资源、重复内容、机构引用和部署校验全部通过后才报告线上发布成功。submit 只能通过本机当前进程的 GH_TOKEN 使用我自己的 GitHub 凭证。不要读取、打印、询问或保存 token，不要将 token 写入草稿、命令行参数、日志或回执。提交后保存不含 token 的 receipt 并运行 status。只有 status 返回 deployed 才告诉我线上发布成功，失败或等待时说明确切状态和失败步骤。
```

## 提交和状态

```powershell
node scripts/site/publish-article.mjs status --receipt .\article-receipt.json
```

`submit` 输出不含 token 的 JSON receipt，包含提交 SHA、机构 ID 和图片哈希。将这段 JSON 保存到本机文件后，`status` 可检查 GitHub Actions 结果以及生产 release 标记、文章页、机构档案链接和实际图片内容。退出码 0 表示文章和图片均已在生产验证，2 表示工作流仍在运行，1 表示失败或尚不能确认部署。CI 失败或部署失败不会报告为发布成功。工作流部署阶段保留现有服务器版本切换和回滚。

## 仓库路径与公开页面

- 商家文章：`data/articles/<merchantId>/<articleId>.json`
- 科普文章：`data/articles/education/<articleId>.json`
- 咨询文章：`data/articles/consultation/<articleId>.json`
- 商家图片：`public/article-media/<merchantId>/<articleId>/<01.jpg|01.png|01.webp>`
- 科普图片：`public/article-media/education/<articleId>/<01.jpg|01.png|01.webp>`
- 咨询图片：`public/article-media/consultation/<articleId>/<01.jpg|01.png|01.webp>`
- 文章详情：`/submissions/<articleId>`
- 分类列表：`/submissions?category=merchant|education|consultation`
- 科普入口：`/?page=learn`，其中展示投稿科普文章
- 商家档案：`/merchants/<merchantId>`

文章和所有图片在一个 Git commit 中提交。文章 ID 由类别、稳定机构 ID（商家类）和规范化标题确定。重复文章 ID、字段错误、无效类别、商家匹配歧义和图片引用问题都会停止提交。CI 在类型检查、测试之后验证每篇文章的 schema、类别目录、机构目录和详情分片引用、图片哈希及文件完整性，然后构建。仅 `main` push 会部署。服务器切换后再检查 release SHA、文章详情、类别列表、商家机构关联和图片哈希；任一检查失败都按现有流程回滚。

旧 HTTPS 接口 `POST /api/articles` 已退役并返回 HTTP 410。历史 SQLite 文章在列表和详情页中继续以只读方式读取。
