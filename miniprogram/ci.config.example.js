/**
 * miniprogram-ci upload config (example).
 *
 * Prerequisites (WeChat MP admin → 开发 → 开发管理 → 开发设置):
 * 1. Generate 代码上传密钥 and save as private.KEY (never commit).
 * 2. Add this machine's public IP to 上传IP白名单 (currently expected: 3.220.100.176).
 *
 * Usage (from repo root, after key exists):
 *   npm i -D miniprogram-ci
 *   node miniprogram/ci.upload.js
 *
 * Copy this file to ci.config.local.js and set privateKeyPath — that file is gitignored.
 */
module.exports = {
  appid: "wx3761c5e1ddb8b617",
  type: "miniProgram",
  projectPath: __dirname,
  privateKeyPath: "/path/to/private.wx3761c5e1ddb8b617.key",
  ignores: ["node_modules/**/*", "ci.*.js", "README.md", "project.private.config.json"],
};
