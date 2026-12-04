const { prefetchList, getSession } = require("./utils/api");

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
    // One round-trip bootstrap (login + list) when cold; background refresh if warm.
    prefetchList().catch((err) => {
      console.warn("mp prefetch", err);
    });
    if (!getSession()) {
      console.warn("mp session empty at launch — waiting for bootstrap");
    }
  },
});
