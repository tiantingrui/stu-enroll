const { createEnrollment, ensureSession } = require("../../utils/api");

function todayLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

Page({
  data: {
    enrollDate: todayLocal(),
    studentName: "",
    enrollType: "新签",
    amountYuan: "",
    lessonCount: "",
    paymentMethod: "微信",
    paymentOptions: ["微信", "支付宝", "（空）"],
    paymentIndex: 0,
    remark: "",
    loading: false,
    error: "",
    okMsg: "",
  },

  onShow() {
    // Keep session warm so the first submit does not pay login latency.
    ensureSession().catch((err) => {
      console.warn("form session", err);
    });
  },

  onDateChange(e) {
    this.setData({ enrollDate: e.detail.value });
  },

  onNameInput(e) {
    this.setData({ studentName: e.detail.value });
  },

  onAmountInput(e) {
    this.setData({ amountYuan: e.detail.value });
  },

  onLessonInput(e) {
    this.setData({ lessonCount: e.detail.value });
  },

  onRemarkInput(e) {
    this.setData({ remark: e.detail.value });
  },

  setType(e) {
    this.setData({ enrollType: e.currentTarget.dataset.type });
  },

  onPaymentChange(e) {
    const paymentIndex = Number(e.detail.value);
    const label = this.data.paymentOptions[paymentIndex];
    this.setData({
      paymentIndex,
      paymentMethod: label === "（空）" ? "" : label,
    });
  },

  resetForm() {
    this.setData({
      okMsg: "已保存",
      studentName: "",
      amountYuan: "",
      lessonCount: "",
      remark: "",
      enrollType: "新签",
      paymentMethod: "微信",
      paymentIndex: 0,
      enrollDate: todayLocal(),
      error: "",
    });
  },

  async onSubmit() {
    const {
      enrollDate,
      studentName,
      enrollType,
      amountYuan,
      lessonCount,
      paymentMethod,
      remark,
      loading,
    } = this.data;
    if (loading) return;
    if (!studentName.trim() || !amountYuan.trim() || !enrollDate) {
      this.setData({ error: "请填写日期、姓名与金额", okMsg: "" });
      return;
    }
    const amountNum = Number(amountYuan);
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      this.setData({ error: "请填写有效报名金额", okMsg: "" });
      return;
    }
    let lessonNum = null;
    if (lessonCount.trim() !== "") {
      lessonNum = Number(lessonCount);
      if (!Number.isInteger(lessonNum) || lessonNum < 0) {
        this.setData({ error: "课次须为非负整数", okMsg: "" });
        return;
      }
    }

    this.setData({ loading: true, error: "", okMsg: "" });
    try {
      await createEnrollment({
        enrollDate,
        studentName: studentName.trim(),
        enrollType,
        amountYuan: amountNum,
        lessonCount: lessonNum,
        paymentMethod: paymentMethod || null,
        remark: remark.trim(),
      });
      const app = getApp();
      if (app && app.globalData) app.globalData.historyNeedsRefresh = true;
      this.resetForm();
      wx.showToast({ title: "保存成功", icon: "success", duration: 1200 });
      // Switch immediately — history paints from updated cache.
      wx.switchTab({ url: "/pages/history/history" });
    } catch (err) {
      const msg = (err && err.message) || "保存失败";
      this.setData({ error: msg });
      wx.showToast({ title: msg.slice(0, 14), icon: "none", duration: 2500 });
    } finally {
      this.setData({ loading: false });
    }
  },
});
