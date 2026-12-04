/**
 * Upload miniprogram via miniprogram-ci (Linux-friendly; DevTools is macOS/Windows only).
 * Requires local private key from WeChat admin — do not commit the key.
 */
const fs = require("fs");
const path = require("path");

async function main() {
  const localConfigPath = path.join(__dirname, "ci.config.local.js");
  if (!fs.existsSync(localConfigPath)) {
    console.error(
      "Missing miniprogram/ci.config.local.js — copy from ci.config.example.js and set privateKeyPath.",
    );
    process.exit(1);
  }
  const cfg = require(localConfigPath);
  if (!cfg.privateKeyPath || !fs.existsSync(cfg.privateKeyPath)) {
    console.error("privateKeyPath missing or file not found:", cfg.privateKeyPath);
    process.exit(1);
  }

  let ci;
  try {
    ci = require("miniprogram-ci");
  } catch {
    console.error("Install first: npm i -D miniprogram-ci");
    process.exit(1);
  }

  const project = new ci.Project({
    appid: cfg.appid,
    type: cfg.type || "miniProgram",
    projectPath: cfg.projectPath || __dirname,
    privateKeyPath: cfg.privateKeyPath,
    ignores: cfg.ignores || [],
  });

  const version = process.env.MP_UPLOAD_VERSION || "1.0.0";
  const desc =
    process.env.MP_UPLOAD_DESC ||
    "enrollment form + history (Vercel /api/mp backend)";

  console.log("Uploading", cfg.appid, version, desc);
  const uploadResult = await ci.upload({
    project,
    version,
    desc,
    setting: {
      es6: true,
      minified: true,
    },
    onProgressUpdate: console.log,
  });
  console.log("Upload OK", uploadResult);
  console.log(
    "Next: mp.weixin.qq.com → 版本管理 → 开发版本 → 选为体验版 → share 体验版 QR.",
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
