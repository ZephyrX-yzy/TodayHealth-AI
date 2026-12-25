# 免费服务核对记录

核对日期按开发环境为 2026-12-25。额度仅供部署前核对。没有检查私人账单，也没有使用任何在线推理。上线时再次核实账户、地区、模型、用量、数据处理位置与条款。服务不支持所在地区、不能确认免费上限、存在自动扣款或模型需付费时保持 off。

|服务|公开资料与采用范围|账户和数据边界|
|---|---|---|
|Cloudflare|[Workers Free](https://developers.cloudflare.com/workers/platform/limits/) 每天 100,000 请求。[D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) 每天读取 500 万行、写入 10 万行，账户 5 GB。[限制](https://developers.cloudflare.com/d1/platform/limits/) 每库 500 MB，Time Travel 7 天。索引会增加计数。|需要有权创建资源的免费账户。数据经 Cloudflare 网络处理，D1 由账户管理人控制。本项目未指定地域驻留。中国大陆网络和常规全球网络并非同一部署条件，不能保证当地连通。|
|Workers AI|[定价](https://developers.cloudflare.com/workers-ai/platform/pricing/) 免费分配 10,000 Neurons/日，按账户共享，非请求次数。仅选择 [@cf/openai/gpt-oss-20b](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/)。|必须留在 Free，Paid 可超额计费。[数据规则](https://developers.cloudflare.com/workers-ai/platform/data-usage/) 标准推理通常不保留完成请求后不再需要的输入输出，保留必要元数据，存在法律和有状态功能例外。本项目不接 AI Gateway。|
|GroqCloud|[限流](https://console.groq.com/docs/rate-limits) 与[公开表](https://console.groq.com/docs/rate-limits?trk=article-ssr-frontend-pulse_little-text-block) 的 openai/gpt-oss-20b 参考 10 RPM、100 RPD、8K TPM、200K TPD。按组织与后台实际限制为准。|[账单说明](https://console.groq.com/docs/billing-faqs) 要求核实 Free，不能启用 Developer。[保留政策](https://console.groq.com/docs/your-data) 通常不保留推理正文，存在可靠性、安全和特定功能例外，元数据及适用的美国存储风险需考虑。[地区与资格](https://console.groq.com/docs/legal/services-agreement) 受出口规则和服务条款约束。|
|硅基流动中国站|[限流规则](https://docs.siliconflow.cn/docs/userguide/faqs/rate-limit-and-upgradation) 的 RPM、TPM 是容量限制。[官方示例](https://www.siliconflow.cn/about) 列出 Hunyuan-MT-7B。适配器预留 tencent/Hunyuan-MT-7B，翻译模型可能无法按指令返回标签，未确认当前账号可用的零价 SKU 或固定免费次数。|[模型页](https://cloud.siliconflow.cn/open/models?types=chat) 和[隐私说明](https://docs.siliconflow.cn/docs/legals/privacy-policy-summary) 涉及注册、部分服务实名和区域条款。[留存说明](https://www.siliconflow.cn/news/rnhm85zzx3pigl0zhul8tdqz) 区分持久元数据和通常不持久化的交互内容。未核明前不得启用。|

三家均未取得针对使用者所在地与账户的可用性证明。未从公开文档获得适用于每个账户的完整国家列表。不得用 VPN、替代账号或跨供应商转发来绕过限制。

## 运行行为

统计和建议始终来自本机。智能体可解释的内容限定为两区间均值的升降与记录覆盖程度。Worker 只接受 higher、lower、flat 和 limited、enough。模型仅选择已审核的解释类别，选择不匹配会被拒绝，不展示模型自由文本。没有通用医疗对话功能。没有问题原文、时间、姓名、设备 ID、具体指标或数值发给模型。

仅在用户明确选择、服务器已复核免费资格、仍在免费计划且完成单独授权后，才在排除出 Git 的线上配置 vars 设置 FREE_ONLY 为 verified、FREE_PROVIDER 为 cloudflare、groq 或 siliconflow 其中之一。Cloudflare 需独立 AI binding 名 AI。备用服务只能在 Secret 设置 GROQ_KEY 或 SILICONFLOW_KEY。部署脚本仅部署 off，启用 AI 需要单独复核后人工部署。网页设置中重新选择并确认，退出或刷新失效。

每账户最多 3 次/分钟、12 次/UTC 日。固定短提示，输出上限 256 token，8 秒超时。日志仅记录尝试时间、次数和模式，不核算真实账单。平台即使超时也可能计量。实际用量看提供商控制台。失败、限流、拒绝、无凭证或异常输出立即使用本地分析，绝不自动改投另一家。若免费政策变化，关闭部署开关并撤销对应 Secret。

