const { ensureSession } = require("./utils/api");

App({
  globalData: {
    apiBase: "https://instant-oboe-sspee37-terrys-projects-85cd9c53.vercel.app",
  },
  onLaunch() {
    ensureSession().catch((err) => {
      console.warn("mp session", err);
    });
  },
});
