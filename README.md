# 学员报名

辅导班学员报名登记 H5（手机 / 微信内置浏览器）。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3000 ，预览口令：`2468`。

本地使用 PGlite（内存库）；发布后使用平台提供的 Postgres（`DATABASE_URL`）。

## 发布

应用声明了 Postgres（`cursor-app.json`）。请设置 Secrets 中的 `STAFF_PIN` 作为工作人员共享口令。
