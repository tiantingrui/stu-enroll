const { prefetchList, diag } = require("./utils/api");

App({
  globalData: {
    apiBase: "https://instant-oboe-sspee37-terrys-projects-85cd9c53.vercel.app",
    listCache: null,
    mpSession: "",
    historyNeedsRefresh: false,
  },
  onLaunch() {
    try {
      this.globalData.mpSession = wx.getStorageSync("mp_session") || "";
    } catch (e) {
      this.globalData.mpSession = "";
    }
    diag("launch", "1.0.4");
    prefetchList();
  },
});
