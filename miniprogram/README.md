# 学员报名 · 微信小程序

原生小程序（报名 + 记录），数据走现有 Vercel/Neon 后端。  
**SHARE_TOKEN 只在服务端**；小程序通过 `/api/mp/session` 换会话，请求带 `X-MP-Session`，不内置口令。

## 用微信开发者工具打开（本地预览）

1. 安装并打开 [微信开发者工具](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)。
2. 选择 **导入项目** / **打开项目**。
3. 目录选本仓库里的 `miniprogram/` 文件夹（不是仓库根目录）。
4. AppID 已写在 `project.config.json`：`wx3761c5e1ddb8b617`（与微信后台一致即可）。
5. 详情 → 本地设置：开发阶段可勾选 **不校验合法域名**（正式上线前必须配域名，见下）。
6. 编译运行即可预览「报名」「记录」两个 Tab。

**当前不要**点「上传」/「提交审核」——等后端域名与密钥配好、自测通过后再上传。

## 后端（Vercel）需配置

在 Vercel 项目环境变量中设置（勿发到聊天）：

| 变量 | 用途 |
| --- | --- |
| `WECHAT_APP_ID` | `wx3761c5e1ddb8b617` |
| `WECHAT_APP_SECRET` | 微信公众平台 → 开发 → 开发管理 → 开发设置 → AppSecret |
| `SHARE_TOKEN` 或 `MP_SESSION_SECRET` | 签发小程序会话（可用现有 SHARE_TOKEN） |
| `DATABASE_URL` | 已有 Neon |

开发未配 AppSecret 时，可临时设 `MP_ALLOW_DEV_LOGIN=1`（仅开发）。

微信公众平台 → 开发 → 开发管理 → 服务器域名，将  
`https://instant-oboe-sspee37-terrys-projects-85cd9c53.vercel.app`  
加入 **request 合法域名**。

API：

- `POST /api/mp/session` `{ code }` → `{ session }`
- `GET/POST /api/mp/enrollments`（需 `X-MP-Session`）

## 修改后端地址

编辑 `miniprogram/app.js` 里的 `globalData.apiBase`。

## 无开发者工具时用 CI 上传（Linux）

本仓库带 `ci.config.example.js` + `ci.upload.js`。

1. 微信公众平台 → 开发设置 → **生成代码上传密钥**，保存为本地 `private.wx3761c5e1ddb8b617.key`（勿提交）。
2. 同一页 **上传 IP 白名单** 加入跑 CI 的公网 IP（本云环境曾记录为 `3.220.100.176`，以当时出口为准）。
3. 复制 `ci.config.example.js` → `ci.config.local.js`，改 `privateKeyPath`。
4. `npm i -D miniprogram-ci && node miniprogram/ci.upload.js`
5. 公众平台 → 版本管理 → 开发版本 → **选为体验版** → 把体验成员加好后扫体验版码。
