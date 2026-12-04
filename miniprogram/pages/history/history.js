const { listEnrollments, filterCached } = require("../../utils/api");

const SEARCH_DEBOUNCE_MS = 220;

function formatAmount(amount, lessons) {
  const n = Number(amount);
  const money = Number.isFinite(n)
    ? `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}元`
    : `${amount}元`;
  if (lessons === null || lessons === undefined || lessons === "") return money;
  return `${money} / ${lessons}次课`;
}

function mapItems(rows) {
  return (rows || []).map((row) => ({
    id: row.id,
    student_name: row.student_name,
    enroll_type: row.enroll_type,
    enroll_date: row.enroll_date,
    payment_method: row.payment_method,
    remark: row.remark,
    displayAmount: formatAmount(row.amount_yuan, row.lesson_count),
    typeClass: row.enroll_type === "续费" ? "type-renew" : "type-new",
  }));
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
    // First paint from memory/storage before any network wait.
    this.paintFromCache("");
  },

  onShow() {
    const app = getApp();
    const force = Boolean(app && app.globalData && app.globalData.historyNeedsRefresh);
    if (app && app.globalData) app.globalData.historyNeedsRefresh = false;
    this.load({ soft: this.data.items.length > 0, forceNetwork: force });
  },

  onUnload() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
  },

  onPullDownRefresh() {
    this.load({ soft: false, forceNetwork: true }).finally(() =>
      wx.stopPullDownRefresh(),
    );
  },

  onSearchInput(e) {
    const q = e.detail.value;
    this.setData({ q });
    // Instant local filter for perceived speed; network follows after debounce.
    this.paintFromCache(q);
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => {
      this.load({ soft: true });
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

  async load({ soft, forceNetwork } = {}) {
    const reqId = ++this._reqId;
    const q = this.data.q;
    const painted = this.paintFromCache(q);
    this.setData({
      loading: !soft && !painted,
      refreshing: Boolean(soft || painted),
      error: "",
    });

    try {
      const data = await listEnrollments(q, { forceNetwork });
      if (reqId !== this._reqId) return;
      if (data && data.notModified && painted) {
        this.setData({ refreshing: false, loading: false, fromCache: true });
        return;
      }
      const items = mapItems(data.items || []);
      this.setData({
        items,
        total: typeof data.total === "number" ? data.total : items.length,
        sampleData: Boolean(data.sampleData),
        fromCache: Boolean(data.fromCache),
      });
    } catch (err) {
      if (reqId !== this._reqId) return;
      // Keep cached rows if we already painted them.
      this.setData({
        error: (err && err.message) || "加载失败",
        items: painted || soft ? this.data.items : [],
      });
    } finally {
      if (reqId === this._reqId) {
        this.setData({ loading: false, refreshing: false });
      }
    }
  },
});
