const { prefetchList } = require("./utils/api");

App({
  globalData: {
    apiBase: "https://instant-oboe-sspee37-terrys-projects-85cd9c53.vercel.app",
    listCache: null,
    historyNeedsRefresh: false,
  },
  onLaunch() {
    // Warm session + first page of history in the background for faster tab paint.
    prefetchList().catch((err) => {
      console.warn("mp prefetch", err);
    });
  },
});
