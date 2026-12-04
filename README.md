# 学员报名

辅导班学员报名登记 H5（手机 / 微信内置浏览器）。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3000 。本地无 `DATABASE_URL` 时用内存库与示例数据，可不设分享密钥。

## 发布（微信可打开）

1. 可见性选 **公开（public）**（否则会有 Cursor 登录墙，微信打不开）。
2. 在 Secrets 中配置 `SHARE_TOKEN`：至少 24 位随机串。
3. 工作人员用完整链接打开：`https://stu-enroll.apps.grok.bot/?t=<SHARE_TOKEN>`  
   首次打开后会写入会话 Cookie；勿把裸域名发给外人。

应用内无工作人员口令输入框；访问靠分享链接中的密钥。写操作仍有同源 CSRF 校验与速率限制。
