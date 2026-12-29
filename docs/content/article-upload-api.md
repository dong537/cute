# 文章上传 API

在 AI 工具的凭证设置中保存分配给你的令牌，供工具作为环境变量 `CUTE_ARTICLE_UPLOAD_TOKEN` 读取。工具调用 `POST https://43.142.180.38/api/articles`，并发送下面两个请求头。

| 请求头 | 值 |
| --- | --- |
| `Authorization` | `Bearer <令牌>` |
| `Content-Type` | `application/json`，UTF-8 |

上传成功后，正文立即出现在[公开文章列表](https://43.142.180.38/submissions)。任何读者都可以打开响应返回的文章地址。

## 请求正文

```json
{
  "title": "文章标题",
  "summary": "给读者看的文章摘要。",
  "author": "公开署名",
  "sections": [
    {
      "heading": "小标题",
      "paragraphs": ["正文第一段。", "正文第二段。"]
    }
  ]
}
```

`author` 可以省略。正文以纯文本显示。标题最多 160 字符，摘要最多 500 字符，署名最多 80 字符。每篇文章包含 1 至 12 个小节，每节标题最多 100 字符，每节包含 1 至 12 段，每段最多 5,000 字符。所有文字合计最多 40,000 字符，整个请求最多 100,000 字节。

建议 AI 工具为每篇稿件生成一个 UUID 作为 `Idempotency-Key`。网络错误后重试时保留同一个请求头和相同正文，服务会返回首次发布的文章地址。

## Python 示例

把正文保存在 UTF-8 的 `article.json`。在 AI 工具的运行环境设置令牌后，以下脚本会打印公开链接。

```python
import os
from pathlib import Path
from urllib.parse import urljoin
from urllib.request import Request, urlopen
from uuid import uuid4
import json

base_url = "https://43.142.180.38"
request = Request(
    base_url + "/api/articles",
    data=Path("article.json").read_bytes(),
    headers={
        "Authorization": "Bearer " + os.environ["CUTE_ARTICLE_UPLOAD_TOKEN"],
        "Content-Type": "application/json",
        "Idempotency-Key": str(uuid4()),
    },
    method="POST",
)
with urlopen(request, timeout=30) as response:
    print(urljoin(base_url, json.load(response)["url"]))
```

使用同一个 `Request` 对象执行重试，即可保留原来的 `Idempotency-Key`。跨进程重试时需先保存此值。

## 响应状态

| 状态码 | 含义 |
| --- | --- |
| `201` | 已公开，响应包含 `id`、`publishedAt` 和相对地址 `url` |
| `200` | 相同凭证、请求键和正文已提交，返回同一个公开地址 |
| `400` | JSON 或文章字段不符合要求 |
| `401` | 令牌缺失、无效或已撤销 |
| `403` | 上传需要 HTTPS |
| `409` | 此请求键已有不同正文，为新文章生成新的请求键 |
| `413` | 请求正文超过大小限制 |
| `415` | 请求头需要指定 `application/json` |
| `429` | 每个令牌每小时最多 20 次请求，等待 `Retry-After` 指定的秒数 |
| `503` | 投稿服务暂不可用，可以使用原请求键重试 |

## 运维

三把令牌分别对应仓库的 Actions secrets `ARTICLE_UPLOAD_KEY_1_SHA256`、`ARTICLE_UPLOAD_KEY_2_SHA256` 和 `ARTICLE_UPLOAD_KEY_3_SHA256`。GitHub 与服务器使用令牌的 SHA-256 摘要校验请求。轮换时更新对应的摘要并运行 Deploy。撤销时删除对应份额的 secret 并运行 Deploy。

文章保存在服务器 `/opt/cute/shared/articles/published.sqlite`。它独立于每次上传的源码发布目录，可按服务器的 SQLite 备份流程备份。
