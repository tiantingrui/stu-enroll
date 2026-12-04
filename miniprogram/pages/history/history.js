const { listEnrollments } = require("../../utils/api");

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
    loading: false,
    error: "",
    sampleData: false,
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load().finally(() => wx.stopPullDownRefresh());
  },

  onSearchInput(e) {
    this.setData({ q: e.detail.value });
  },

  onSearch() {
    this.load();
  },

  async load() {
    this.setData({ loading: true, error: "" });
    try {
      const data = await listEnrollments(this.data.q);
      const items = (data.items || []).map((row) => ({
        ...row,
        displayAmount: formatAmount(row.amount_yuan, row.lesson_count),
      }));
      this.setData({
        items,
        sampleData: Boolean(data.sampleData),
      });
    } catch (err) {
      this.setData({ error: (err && err.message) || "加载失败", items: [] });
    } finally {
      this.setData({ loading: false });
    }
  },
});
