# 学员报名

辅导班学员报名登记 H5（手机 / 微信内置浏览器）。

## 本地运行

```bash
npm install
# 在 .env.local 中设置（勿提交）：
# STAFF_PIN=至少8位的口令
# SESSION_SECRET=至少16位的随机字符串
npm run dev
```

打开 http://127.0.0.1:3000 ，使用 `.env.local` 中的口令登录。

本地使用 PGlite（内存库，可带虚构示例数据）；发布后使用平台 Postgres（`DATABASE_URL`），不会自动写入示例学员。

## 发布

请在 Secrets 中设置：

- `STAFF_PIN`：工作人员共享口令（至少 8 位）
- `SESSION_SECRET`：会话签名密钥（至少 16 位随机串，勿与口令相同）
