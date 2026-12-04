# 学员报名

辅导班学员报名登记 H5（手机 / 微信内置浏览器）。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3000 。本地无 `DATABASE_URL` 时用内存库与示例数据，可不设 `ACCESS_TOKEN`。

## 发布（微信可打开）

1. 可见性选 **公开（public）**（否则 Cursor 登录墙会挡住微信）。
2. Secrets 配置 `ACCESS_TOKEN` 或已有的 `SHARE_TOKEN`（至少 24 位随机串；二者等价）。
3. 用完整链接打开（把密钥换成 Secrets 里的值）：

```
https://stu-enroll.apps.grok.bot/?t=<TOKEN>
```

或路径形式：

```
https://stu-enroll.apps.grok.bot/t/<TOKEN>
```

无密钥时界面与 API 直接拒绝；无口令输入页。API 也可带 `Authorization: Bearer <TOKEN>` 或 `X-Access-Token`。
