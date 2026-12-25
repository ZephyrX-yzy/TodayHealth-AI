# 上线与回退

## 静态前端

GitHub Pages 仅托管 dist。使用 [GitHub Free 公共仓库](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) 和 [Actions 工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)。若需保留私有源码，另选满足免费条件的静态主机，例如只上传构建产物，并按实际部署目录调整 Vite base。不要向静态主机提交任何 Secret。

1. 从开发目录运行 README 测试和生产构建。检查 git status、git log --all --stat 和 npm run check。脚本会逐个扫描暂存文件、所有可达提交和构建文本。另行人工检查所有素材和提交者邮箱。只允许静态资产、程序、合成测试和公开文档。
2. 在官方 GitHub CLI 验证目标账号，浏览器完成授权，工作流上传需要 workflow 权限。保留干净的 main 分支且无已有远端。首次发布可在 PowerShell 执行 `./scripts/publish.ps1 -Owner <GitHub用户名> -PublishPublic`。便携 gh 用 -Gh 指定可执行文件路径。遇到同名仓库自动停止，不覆盖。
3. 若新建成功但推送或启用失败，只对刚创建且确认属于自己的仓库操作。确认 origin 后推送 main。Settings → Pages → Source 选 GitHub Actions，再到 Actions → Pages → Run workflow。后续 push 自动构建。检查部署状态、静态资源、manifest、Service Worker 和刷新。站点子路径固定为 /TodayHealth-AI/，使用 hash 路由。用无痕窗口检查首次进入无数据，再用隔离模拟账号验收跨域。
4. 如需下线，在 Pages 设置中 Unpublish，停用部署工作流。客户端应清除站点数据以去掉离线副本。回退代码优先用 git revert 创建新提交再构建。

## 独立 Cloudflare 后端

1.1 版同时提供独立登录站点。先阅读 [部署补充](APPLE.md)。

只有核实账号、地区、Free 计划、用户授权与配额后才继续。不绑定支付方式，不启用自动充值。先确认没有同名服务，默认使用独立的 todayhealth-ai Worker 和 todayhealth D1。使用已有 Cloudflare 账号运行 Wrangler 登录，确认当前账号。部署命令在项目根目录执行。

```powershell
npx wrangler whoami
npx wrangler d1 create todayhealth
./scripts/deploy-worker.ps1 -DatabaseId <新数据库UUID> -Origin https://<用户名>.github.io -VerifiedFreePlan
```

如 CLI 询问是否写入公共配置，选择否。部署脚本只将实际 ID 与允许的单个网站源写入未跟踪的 wrangler.live.jsonc，只在 Worker 上设置 OWNER_HASHES。首次配置生成密码学随机登录密钥，原件在未跟踪的 private/live.key。及时转存密码管理器并保护本机。永远不要发送密钥到聊天、日志、截图或仓库。重复运行的配置只用于同一专用服务。AI 保持 off，单独授权见 PROVIDERS。D1 Free 的 Time Travel 可能保留 7 日恢复窗口。

部署环境用 VITE_API_ORIGIN 自动注入已验证的 Worker HTTPS 根地址，无尾斜杠。Cloudflare 只接收允许源的跨域浏览器请求。快捷指令等没有 Origin 的客户端同样必须携带凭证。只接受 POST application/json 和 Authorization Bearer，禁止请求 URL 带参数。登录密钥由高熵随机数生成，后端仅保存摘要与随机用户标识。每个用户独立 scope。网页会话 24 小时，单个配对写凭证 90 天，再配对使旧凭证失效。数据库保存凭证摘要，不记录正文到应用日志。若登录密钥丢失或泄露，立即停止 Worker 访问，在受控环境替换 OWNER_HASHES 中对应用户的摘要并删除该用户所有 auth 行。保留随机用户标识才能继续访问原记录。

|接口|授权和参数|
|---|---|
|/login|个人登录密钥，consent 为 true，换取会话|
|/pair、/revoke|会话，配对需 consent、metrics、zone、source，撤销停止设备及待兑换码|
|/exchange|仅凭一次性配对码换取设备凭证|
|/login-code、/redeem|本机登录密钥请求一次性码，独立站点用码换取会话|
|/steps、/status|设备凭证，分别提交纯数字与失败状态|
|/ingest|仅配对写入凭证，samples 数组，详见快捷指令教程|
|/pull|会话，cursor 从 0 开始，每页 200，循环至 more 为 false|
|/ai|会话，单次同意，后端白名单和免费开关同时生效|
|/logout、/erase|会话，删除需 erase 为 true|

若暂停服务，先撤销配对和停用自动化，再按需导出、删除云端记录和本地副本，最后在控制台停用 Worker。若要删除数据库本身，请再次确认备份和权限。部署脚本不会自动删除云资源。

