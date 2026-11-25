# 宠物商家信源 URL 覆盖复核（2026-11-25）

本记录复核八公、爱宠网、萌宠网、动物星球四站的公开商家 URL 发现范围。方法是读取公开 robots.txt、sitemap、少量目录页和代表性详情页，对 sitemap 的 loc 计数；未批量请求详情、核实经营状态或取得再利用授权。下列数量是 URL 候选快照，不等于有效、独立、可商用的商家数。

## 四站结论

| 站点 | 公开目录与 sitemap 证据 | 现有适配器遗漏或风险 |
| --- | --- | --- |
| 八公 | [北京寄养目录](https://www.bagong.cn/jiyang/beijing/)自述 546 家，分页链接到第 46 页；[上海寄养目录](https://www.bagong.cn/jiyang/shanghai/)显示 1 条。robots 声明的 [sitemap](https://www.bagong.cn/sitemap.xml)返回 404。 | 当前种子只有北京，至少漏掉上海的[圣宠宠物店（上海浦东新区店）](https://www.bagong.cn/s1862/service?t=jiyang)。URL 分类规则接受上海目录，但缺发现入口。 |
| 爱宠网 | [sitemap](https://achong.net/sitemap.xml)共 2,797 个 loc；hospital 前缀共 2,331 个，含数字医院详情 2,308 个、成都及区县目录 22 个、医院根目录 1 个。 | 已检查的医院 URL 均匹配当前适配器的详情与目录路径；未发现额外商家详情类型。sitemap 完整性未获证实。 |
| 萌宠网 | [sitemap](https://www.mengchong.cn/sitemap.xml)共 8,918 个 loc，其中 dianpu 店铺 1,629 个、yiyuan 宠物医院 2,181 个、chongwu 宠物购买 1 个。 | 当前仅接受 dianpu/数字.html，明确漏掉医院 2,181 个和购买类 1 个详情候选。sitemap 至少有 1 个异常 loc，入队前要校验 URL。 |
| 动物星球 | [sitemap index](https://www.apwol.com/sitemap_index.xml)列有 provider、city、place 等分表；[provider sitemap](https://www.apwol.com/sitemap_provider.xml)有 206 个 loc，含 203 个城市 provider 详情和 3 个 provider 入口；[city sitemap](https://www.apwol.com/sitemap_city.xml)有 333 个城市根页，[place sitemap](https://www.apwol.com/sitemap_place.xml)有 142 个动物园或市场等地点页。 | 已检查的 provider 详情符合当前适配器路径；city 根页与 place 页面不直接是 provider 商家详情。尚不能据 sitemap 宣称全站绝对完整。 |

## 关键页面核验

- 八公[上海第一页](https://www.bagong.cn/jiyang/shanghai/)仅有上述 1 张上海浦东商家卡片，未见下一页；[上海第二页](https://www.bagong.cn/jiyang/shanghai/?p=2)虽可访问，却自述 0 家且没有商家卡片。目前只能确认上海 1 条。公开[城市切换链接](https://www.bagong.cn/city?page=jiyang)返回 404；不能靠生成城市拼音路径枚举。
- 八公[成都路径](https://www.bagong.cn/jiyang/chengdu/)标题和描述声称成都有 546 家，但所见 12 张卡片均是北京地址并与北京列表重复。这是回退或错误映射的证据，不是成都商家数量。任何新增城市须抽查卡片地址和 ID，异常时停止该分支。
- 萌宠网[医院样本 10628](https://www.mengchong.cn/yiyuan/10628.html)为“虞山动物防疫站（大义分站）”，显示江苏苏州常熟、地址、营业时间、评分，电话为空；[医院样本 8448](https://www.mengchong.cn/yiyuan/8448.html)为“艾吉宠物医院（昌里东路院）”，显示上海浦东、地址、电话、营业时间、评分。它们确属医院商家详情，非百科文章。[医院目录](https://www.mengchong.cn/yiyuan/)还展示各省入口；目录分页是否含未入 sitemap 的商家仍待核。
- 萌宠网[购买类样本](https://www.mengchong.cn/chongwu/8448.html)为“佩格宠馆”，显示四川成都地址、电话、营业时间；[购买宠物目录](https://www.mengchong.cn/chongwu/)仅见这 1 张卡片，无下一页。医院和购买类均有数字 ID 8448，却是不同商家，应按完整 URL 判重。

## Robots 与再利用边界

- [八公 robots.txt](https://www.bagong.cn/robots.txt)：对通用爬虫允许根路径，禁止 core、e、登录、注册、用户等路径；公开寄养目录未在禁令中，但声明的 sitemap 实际返回 404。
- [爱宠网 robots.txt](https://achong.net/robots.txt)：禁止 API、登录、用户、站内搜索和一般查询参数页；sitemap 中无参数的医院详情与目录可作为发现入口。
- [萌宠网 robots.txt](https://www.mengchong.cn/robots.txt)：禁止 d 与部分 e 路径，未禁止 yiyuan、dianpu、chongwu 的公开页面。
- [动物星球 robots.txt](https://www.apwol.com/robots.txt)：禁止 API、admin、user 等路径，未禁止公开 provider sitemap 与详情。

robots 未禁止访问不等于授予版权、数据库使用权、AI 训练权或商业 API 再分发权。对外使用前须逐站核对条款、取得必要授权，并核实商家身份、地址、联系方式和经营状态；个人寄养者与住宅信息不能因为出现在目录中就作为已核实商家公开推荐。

## 后续核对

1. 把八公上海加入经证实的城市入口；其他城市只能从真实链接或人工确认清单扩展，并核对内容城市与路径一致。
2. 为萌宠医院、购买类分别建立路径识别与字段测试；先做 sitemap 候选 URL 校验，再核对详情状态与完整 URL 去重。
3. 以采集队列的已发现、已访问、失败、阻断、有效详情数与上述候选数对账。空页、404、假回退要保留明确状态，不能转换为零商家或采集成功。
