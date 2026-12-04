const { listEnrollments, filterCached, diag } = require("../../utils/api");

const SEARCH_DEBOUNCE_MS = 220;

function formatAmount(amount, lessons) {
  const n = Number(amount);
  const money = isFinite(n)
    ? (n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)) + "元"
    : amount + "元";
  if (lessons === null || lessons === undefined || lessons === "") return money;
  return money + " / " + lessons + "次课";
}

function mapItems(rows) {
  return (rows || []).map(function (row) {
    return {
      id: row.id,
      student_name: row.student_name,
      enroll_type: row.enroll_type,
      enroll_date: row.enroll_date,
      payment_method: row.payment_method,
      remark: row.remark,
      displayAmount: formatAmount(row.amount_yuan, row.lesson_count),
      typeClass: row.enroll_type === "续费" ? "type-renew" : "type-new",
    };
  });
}

Page({
  data: {
    q: "",
    items: [],
    total: 0,
    loading: false,
    refreshing: false,
    error: "",
    sampleData: false,
    fromCache: false,
  },

  _reqId: 0,
  _searchTimer: null,

  onLoad() {
    this.paintFromCache("");
  },

  onShow() {
    const app = getApp();
    const force = !!(app && app.globalData && app.globalData.historyNeedsRefresh);
    if (app && app.globalData) app.globalData.historyNeedsRefresh = false;
    this.load({ soft: this.data.items.length > 0, forceNetwork: force });
  },

  onUnload() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
  },

  onPullDownRefresh() {
    const that = this;
    this.load({ soft: false, forceNetwork: true }).then(
      function () {
        wx.stopPullDownRefresh();
      },
      function () {
        wx.stopPullDownRefresh();
      },
    );
  },

  onSearchInput(e) {
    const q = e.detail.value;
    const that = this;
    this.setData({ q: q });
    this.paintFromCache(q);
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(function () {
      that.load({ soft: true });
    }, SEARCH_DEBOUNCE_MS);
  },

  onSearchClear() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this.setData({ q: "" });
    this.paintFromCache("");
    this.load({ soft: true });
  },

  onSearch() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this.load({ soft: true });
  },

  paintFromCache(q) {
    const cached = filterCached(q);
    if (!cached) return false;
    this.setData({
      items: mapItems(cached.items),
      total: cached.total,
      sampleData: cached.sampleData,
      fromCache: true,
      loading: false,
      error: "",
    });
    return true;
  },

  load(opts) {
    const soft = opts && opts.soft;
    const that = this;
    const reqId = ++this._reqId;
    const q = this.data.q;
    const painted = this.paintFromCache(q);
    this.setData({
      loading: !soft && !painted,
      refreshing: !!(soft || painted),
      error: "",
    });
    diag("list_load", q || "all");

    return listEnrollments(q)
      .then(function (data) {
        if (reqId !== that._reqId) return;
        const items = mapItems(data.items || []);
        that.setData({
          items: items,
          total: typeof data.total === "number" ? data.total : items.length,
          sampleData: !!data.sampleData,
          fromCache: !!data.fromCache,
          loading: false,
          refreshing: false,
        });
      })
      .catch(function (err) {
        if (reqId !== that._reqId) return;
        that.setData({
          error: (err && err.message) || "加载失败",
          items: painted || soft ? that.data.items : [],
          loading: false,
          refreshing: false,
        });
      });
  },
});
