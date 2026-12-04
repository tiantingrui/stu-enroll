# 学员报名

辅导班学员报名登记 H5（手机 / 微信内置浏览器）。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3000 ，可直接使用报名与记录（无需口令）。

本地使用 PGlite（内存库，可带虚构示例数据）；发布后使用平台 Postgres（`DATABASE_URL`），不会自动写入示例学员。

访问控制依赖 Cursor 发布可见性（建议 **team** / private），应用内不再使用工作人员口令。
