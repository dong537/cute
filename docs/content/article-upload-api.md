# GitHub 文章发布流程

发布分支为 `master`。同事用本人的 GitHub fine-grained personal access token，通过仓库中的 CLI 将文章和图片提交到该分支。仓库校验和部署工作流通过、服务器切换成功并通过文章及资源健康检查后，文章会进入投稿文章列表及匹配的机构档案。

## 凭证

在 GitHub 创建只选择 `dong537/cute` 的 fine-grained token。只需仓库权限 `Contents: Read and write` 和 GitHub 必需的 `Metadata: Read`。不要授予 Actions、Administration 或 Issues 权限。仓库分支规则仍适用于 token 用户，若规则不允许直接更新 `master`，发布会失败并报告 GitHub 拒绝。

Token 只在使用者自己的终端进程环境中短暂存在。不要放在草稿、receipt、命令行参数、URL、配置文件、浏览器存储、共享机器配置或服务器中。PowerShell 示例如下。

```powershell
node scripts/site/publish-article.mjs match --draft .\draft.json
if ($LASTEXITCODE -ne 0) { throw '机构匹配未完成' }
$merchantId = Read-Host '核对机构后输入匹配结果中的 ID'
$token = Read-Host 'GitHub fine-grained token' -AsSecureString
try {
  $env:GH_TOKEN = [System.Net.NetworkCredential]::new('', $token).Password
  $receipt = node scripts/site/publish-article.mjs submit --draft .\draft.json --confirm $merchantId
  $submitExitCode = $LASTEXITCODE
  if ($receipt) { $receipt | Set-Content .\article-receipt.json -Encoding utf8 }
  if ($submitExitCode -ne 0) { throw 'GitHub 提交未完成或需要核对发布回执' }
} finally {
  Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue
  $token.Dispose()
}
```

`submit` 在创建 Git 对象前通过 GitHub API 检查当前登录账号、目标仓库和 push 权限，并再次使用目标分支上的权威机构目录匹配草稿。遇到认证、权限、限流、网络、冲突、仓库规则或提交结果不确定时，命令返回非零状态，不会输出成功状态。若返回 commit 未确认的 receipt，可用 `status` 只读核对。

## 草稿格式

草稿是 UTF-8 JSON。机构名称和地区都参与匹配。重名时命令返回机构 ID、地区、地址和机构页面相对 URL，选择后把稳定 ID 写入 `merchant.id` 并重跑匹配。 默认最多显示 30 个候选，结果同时返回候选总数和是否截断；被截断时请补充城市、区县、机构 ID 或更具体地址后重新匹配。无匹配、歧义、字段不足或确认 ID 不一致时不会写入仓库。

```json
{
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

## 提交和状态

```powershell
node scripts/site/publish-article.mjs status --receipt .\article-receipt.json
```

`submit` 输出不含 token 的 JSON receipt，包含提交 SHA、机构 ID 和图片哈希。将这段 JSON 保存到本机文件后，`status` 可检查 GitHub Actions 结果以及生产 release 标记、文章页、机构档案链接和实际图片内容。退出码 0 表示文章和图片均已在生产验证，2 表示工作流仍在运行，1 表示失败或尚不能确认部署。CI 失败或部署失败不会报告为发布成功。工作流部署阶段保留现有服务器版本切换和回滚。

## 仓库路径与公开页面

- 文章：`data/articles/<merchantId>/<articleId>.json`
- 图片：`public/article-media/<merchantId>/<articleId>/<01.jpg|01.png|01.webp>`
- 文章详情：`/submissions/<articleId>`
- 机构档案：`/merchants/<merchantId>`

文章和所有图片在一个 Git commit 中提交。文章 ID 由稳定机构 ID 与规范化标题确定。同机构下相同标题会发生路径冲突并停止提交。CI 在类型检查、测试之后验证每篇文章的 schema、机构目录和详情分片引用、图片哈希及文件完整性，然后构建。仅 `master` push 会部署。服务器切换后再检查 release SHA、文章页面、正确机构关联和图片哈希；任一检查失败都按现有流程回滚。

旧 HTTPS 接口 `POST /api/articles` 已退役并返回 HTTP 410。历史 SQLite 文章在列表和详情页中继续以只读方式读取。
