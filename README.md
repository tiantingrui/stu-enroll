# 学员报名

辅导班学员报名登记 H5（手机 / 微信内置浏览器）。

## 本地运行

```bash
npm install
# 在 .env.local 中设置 STAFF_PIN=你的口令（勿提交）
npm run dev
```

打开 http://127.0.0.1:3000 ，使用 `.env.local` 中的口令登录。

本地使用 PGlite（内存库）；发布后使用平台提供的 Postgres（`DATABASE_URL`）。

## 发布

应用声明了 Postgres（`cursor-app.json`）。请在 Secrets 中设置 `STAFF_PIN` 作为工作人员共享口令；未配置时登录不可用。
