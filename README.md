# 学员报名

辅导班学员报名登记：H5（Vercel）+ **微信小程序**（`miniprogram/`）。

## 本地运行（H5）

```bash
npm install
npm run dev
```

打开 http://127.0.0.1:3000 。本地无 `DATABASE_URL` 时用内存库与示例数据，可不设 `ACCESS_TOKEN`。

## 微信小程序

见 [`miniprogram/README.md`](./miniprogram/README.md)。

用微信开发者工具 **导入 `miniprogram/` 目录**，AppID：`wx3761c5e1ddb8b617`。数据走 Vercel `/api/mp/*`（SHARE_TOKEN 仅服务端）。**先本地预览，配好 AppSecret / 合法域名后再上传。**

## H5（Vercel）

正式域名示例：

```
https://instant-oboe-sspee37-terrys-projects-85cd9c53.vercel.app/?t=<SHARE_TOKEN>
```

环境变量：`SHARE_TOKEN`（或 `ACCESS_TOKEN`）、`DATABASE_URL`。无密钥时 H5 拒绝访问。
