# iOS 27 步数指令

本仓库只提供预制源文件生成器。尚未签名和真机验证，不可直接在 iPhone 导入。运行 `python shortcut/build_steps.py <专用 HTTPS 源> <本地输出.zip>` 生成面向签名者的包。源文件不含任何凭证。请在登录 iCloud 的可信 Mac 上检查后运行 Sign.command，使用 [Apple 官方签名命令](https://support.apple.com/guide/shortcuts-mac/apd455c82f02/mac)。签名完成后将根目录的 TodayHealth.shortcut 隔空投送到测试 iPhone，确认名称为 TodayHealth。

首次运行使用网站一次性配对码。只写凭证保存在指令私有存储，不启用全局共享。不要共用 Apple 账户，无法保证不随 iCloud 同步。恢复出厂设置、设备转让或账户有风险时先撤销设备。每日只取今天最早样本同名来源的步数总和，不等同于健康 App 多源合计。同名设备与跨日、地区格式、锁屏和时区仍需真机核对。授权失败或零值不产生有效记录。拒绝读取、撤销、重配、补传、覆盖范围及私有存储隔离均需通过真机验证后，才能使用 [Apple 分享](https://support.apple.com/guide/shortcuts/apdf01f8c054/ios) 发布干净的模板，并配置已核验的 APPLE_SHORTCUT_URL 和 VITE_SHORTCUT_URL。不得分享已配对的测试副本。

桌面工具读取 private/live.key，只向事先核对并固定的 HTTPS 域发送授权请求，禁止重定向。只在交互窗口展示一次性登录码，勿录像、截屏或开启终端记录。密钥文件按用户选择仍为本机明文，应用不提供防范本机恶意软件的保证。请自己用系统磁盘保护及可信密码管理器保存。服务端 Secret 只含登录摘要及随机账户标识。云端主密钥轮换时保留账户标识。所有授权接口与请求体禁止记录，保持 Observability 关闭，禁止捕获请求头或启用调试代理。

登录码和配对码分别用作 user 与 device，20 个随机十六进制字符，不进入 URL、Git 或 IndexedDB。D1 只保存摘要，5 分钟失效，同类新码替代旧码，兑换使用 D1 原子批次，限流为每 IP 每分钟 10 次兑换。新配对实际兑换时替换旧设备。登录凭据不能直接访问样本。专用站点的登录 Cookie 是 Secure、HttpOnly、SameSite=Strict、Path=/、无 Domain 的 __Host- Cookie，有效期 24 小时。会话过期后重新登录。退出撤销会话并清除本机云副本。设备凭证只可写，90 天到期，可撤销。浏览器不会永久保存设备密钥。如怀疑凭证泄漏，立即撤销并重新配对。限流按 UTC 计算。

多指标参考逻辑见 [TodayHealth.js](../shortcut/TodayHealth.js)，不能导入 iOS。现有设备的上传、撤销和数据保留策略不变。
