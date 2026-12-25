# v1.2 智能体

[Workers AI 免费计划](https://developers.cloudflare.com/workers-ai/platform/pricing/) 每天共用 10,000 Neurons。当前仅用 [GPT-OSS-20B](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/)。线上配置 ai.binding 为 AI，vars 中 FREE_ONLY 为 verified，FREE_PROVIDER 为 cloudflare。免费资格变化时将 FREE_PROVIDER 改回 off。不给其他提供商转发。

默认本地。登录后开启普通问答会发送用户输入和最近三轮对话。授权复盘额外发送所问指标、统计与基线周期、方向和覆盖等级。数值与原始记录留在本机。不要在自由文本中输入个人资料、记录或密钥，过滤无法识别所有隐私内容。切换模式、离开智能体或退出均清空对话，刷新或退出后需重新授权。

每账户每分钟最多 3 次、每天 12 次，输出上限 512 token。超时、超额或回答未通过检查时回到本地统计。日志只记事件、时间与次数。AI 可能出错，不用于诊断或用药。

