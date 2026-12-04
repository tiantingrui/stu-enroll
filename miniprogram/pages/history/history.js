const { listEnrollments } = require("../../utils/api");

const SEARCH_DEBOUNCE_MS = 280;

function formatAmount(amount, lessons) {
  const n = Number(amount);
  const money = Number.isFinite(n)
    ? `${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}元`
    : `${amount}元`;
  if (lessons === null || lessons === undefined || lessons === "") return money;
  return `${money} / ${lessons}次课`;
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
  },

  _reqId: 0,
  _searchTimer: null,

  onShow() {
    this.load({ soft: this.data.items.length > 0 });
  },

  onUnload() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
  },

  onPullDownRefresh() {
    this.load({ soft: false }).finally(() => wx.stopPullDownRefresh());
  },

  onSearchInput(e) {
    const q = e.detail.value;
    this.setData({ q });
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this._searchTimer = setTimeout(() => {
      this.load({ soft: true });
    }, SEARCH_DEBOUNCE_MS);
  },

  onSearchClear() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this.setData({ q: "" });
    this.load({ soft: true });
  },

  onSearch() {
    if (this._searchTimer) clearTimeout(this._searchTimer);
    this.load({ soft: true });
  },

  async load({ soft } = {}) {
    const reqId = ++this._reqId;
    const q = this.data.q;
    this.setData({
      loading: !soft,
      refreshing: Boolean(soft),
      error: "",
    });
    try {
      const data = await listEnrollments(q);
      if (reqId !== this._reqId) return;
      const items = (data.items || []).map((row) => ({
        id: row.id,
        student_name: row.student_name,
        enroll_type: row.enroll_type,
        enroll_date: row.enroll_date,
        payment_method: row.payment_method,
        remark: row.remark,
        displayAmount: formatAmount(row.amount_yuan, row.lesson_count),
        typeClass: row.enroll_type === "续费" ? "type-renew" : "type-new",
      }));
      this.setData({
        items,
        total: typeof data.total === "number" ? data.total : items.length,
        sampleData: Boolean(data.sampleData),
      });
    } catch (err) {
      if (reqId !== this._reqId) return;
      this.setData({
        error: (err && err.message) || "加载失败",
        items: soft ? this.data.items : [],
      });
    } finally {
      if (reqId === this._reqId) {
        this.setData({ loading: false, refreshing: false });
      }
    }
  },
});
