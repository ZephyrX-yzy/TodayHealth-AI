# Apple Health 连接与发布

## 信任边界

GitHub Pages 与同账号其他项目共享浏览器存储，不能作为隔离登录区。因此 Pages 只链接到可信专用 Worker 的 /TodayHealth-AI/。该域名也提供相同的静态前端。两个站点不能替对方迁移或删除 IndexedDB。添加至主屏幕时请选专用地址。不要在不可信页面输入登录密钥。勿将私人站点入口与公开站点的本机数据混为一谈。

桌面工具读取 private/live.key，只向事先核对并固定的 HTTPS 域发送授权请求，禁止重定向。只在交互窗口展示一次性登录码，勿录像、截屏或开启终端记录。密钥文件按用户选择仍为本机明文，应用不提供防范本机恶意软件的保证。请自己用系统磁盘保护及可信密码管理器保存。服务端 Secret 只含登录摘要及随机账户标识。云端主密钥轮换时保留账户标识。所有授权接口与请求体禁止记录，保持 Observability 关闭，禁止捕获请求头或启用调试代理。

登录码和配对码分别用作 user 与 device，20 个随机十六进制字符，不进入 URL、Git 或 IndexedDB。D1 只保存摘要，5 分钟失效，同类新码替代旧码，兑换使用 D1 原子批次，限流为每 IP 每分钟 10 次兑换。新配对实际兑换时替换旧设备。登录凭据不能直接访问样本。专用站点的登录 Cookie 是 Secure、HttpOnly、SameSite=Strict、Path=/、无 Domain 的 __Host- Cookie，有效期 24 小时。会话过期后重新登录。退出撤销会话并清除本机云副本。设备凭证只可写，90 天到期，可撤销。浏览器不会永久保存设备密钥。简版经主动操作导出文件，请只存放在个人 iPhone 本地。文件泄漏时先撤销再重新配对。限流按 UTC 计算。

## Apple 原生动作模板

[TodayHealth.js](../shortcut/TodayHealth.js) 是可执行的完整参考流程。它依赖以下原生动作映射，不能作为已签名的 .shortcut 导入。接口模拟见 tests/shortcut.test.js。Windows 环境无法执行 Apple 签名。暂无经过审核的 iCloud 安装链接。简版无需用户重建完整版动作。

|模板操作|快捷指令作者配置一次的原生动作|
|---|---|
|readPrivateFile / savePrivateFile|在「我的 iPhone」私有目录中读取或保存设备配置。若不存在，询问配对码，不显示文件内容。禁止 iCloud 共享和在指令中写死凭证。|
|askForPairCode / post|「询问输入」文本 → 「获取 URL 内容」POST /exchange，正文 JSON 的 code 为变量。保存返回的 key、expiry、metrics、zone 和 source。后续 POST 请求的 Authorization 使用 Bearer 加空格及 key，绝不拼接 URL。只连接作者验证的固定 HTTPS 主机。|
|now|「当前日期」「格式化日期」，公历 yyyy-MM-dd'T'HH:mm:ssXXX。跨时区或夏令时以实际采样偏移为准。|
|findHealthSamples|仅对 metrics 中启用的类型执行「查找健康样本」。按昨日与今日分开查询，以日历日开始到次日零点的半开区间过滤，开启读取许可，保留样本原始起止时间、值和单位。若未授权或本机无类型则跳过。累计值仅取单一指定设备，睡眠按结束日并仅取 asleep、core、deep、rem。来源映射 watch、phone、scale 或 health。禁止同时计入多个重叠汇总。|
|转换与拼批|按模板的指标目录转换单位。体重 kg/lb、HRV SDNN ms/s、活动 kcal/kJ。每日总量使用当天快照，心率、体重、心肺适能等保留单次记录。过滤重复并用列表每 40 条传一批。请求体只有 samples，不传用户名、设备序列号或原始样本 UUID。|
|wait / notify|429 延迟 60 秒，服务异常按 1 秒、2 秒退避，最多 3 次。原生网络动作若直接中止，解锁后重新运行。拒绝或无结果用 /status 发送枚举，不传零值。只展示数量与状态，401 重新配对。|

签名和分享必须通过 [Apple 支持的分享方式](https://support.apple.com/guide/shortcuts/apdf01f8c054/ios) 或在 Mac 使用 [shortcuts sign](https://support.apple.com/guide/shortcuts-mac/apd455c82f02/mac)。先验证空白安装、配对、权限、重放、拒绝与撤销，删除测试配置后再将 iCloud 链接设置到 APPLE_SHORTCUT_URL。仅允许 www.icloud.com/shortcuts/ 后跟 32 位十六进制标识。未配置时只展示简版和指引。

## 运维

用已核对的 Worker 根地址设置 GitHub Actions 仓库变量 TODAYHEALTH_ORIGIN，同时在本地排除的 .env.production.local 设置 VITE_API_ORIGIN。可选的 VITE_SHORTCUT_URL 必须与已审核链接一致。地址是公开路由，不包含密钥。npm run build 后执行 node scripts/isolated.js，线上配置 assets.directory 指向 ./.tmp/isolated。保持 D1 和 Secret 绑定不变，先检查 Wrangler dry-run，再应用新增迁移并发布。保留旧配置与回退版本 ID。v1.0.0 标签对应前端旧版。回退应保留现有表、用户和样本，不能通过清空数据库处理。

在首次部署计算机上，把已验证的 Worker 根地址存入 private/endpoint.local，SHA-256 十六进制校验值存 private/endpoint.sha256.local。两项均不提交。不得使用从不可信网页获得的任意域名。PowerShell 可用 Get-FileHash 核对无 BOM、无换行的 ASCII 地址文件。登录工具对修剪后的地址进行校验。若脚本与本地绑定被同时篡改，这个本地检查不能替代操作系统安全。

只要不手动另行开启，AI 保持关闭。本次不调整套餐、付款、自动充值或原有手动记录。
