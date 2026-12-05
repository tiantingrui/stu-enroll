const { createEnrollment, ensureSession, diag } = require("../../utils/api");

function todayLocal() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + day;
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
    ensureSession().catch(function () {});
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
      paymentIndex: paymentIndex,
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

  onSubmit() {
    const that = this;
    if (this.data.loading) return;

    const enrollDate = this.data.enrollDate;
    const studentName = (this.data.studentName || "").trim();
    const enrollType = this.data.enrollType;
    const amountYuan = (this.data.amountYuan || "").trim();
    const lessonCount = (this.data.lessonCount || "").trim();
    const paymentMethod = this.data.paymentMethod;
    const remark = (this.data.remark || "").trim();

    diag("tap_save", studentName || "empty");

    if (!studentName || !amountYuan || !enrollDate) {
      this.setData({ error: "请填写日期、姓名与金额", okMsg: "" });
      return;
    }
    const amountNum = Number(amountYuan);
    if (!isFinite(amountNum) || amountNum < 0) {
      this.setData({ error: "请填写有效报名金额", okMsg: "" });
      return;
    }
    let lessonNum = null;
    if (lessonCount !== "") {
      lessonNum = Number(lessonCount);
      if (lessonNum !== Math.floor(lessonNum) || lessonNum < 0) {
        this.setData({ error: "课次须为非负整数", okMsg: "" });
        return;
      }
    }

    this.setData({ loading: true, error: "", okMsg: "" });

    createEnrollment({
      enrollDate: enrollDate,
      studentName: studentName,
      enrollType: enrollType,
      amountYuan: amountNum,
      lessonCount: lessonNum,
      paymentMethod: paymentMethod || null,
      remark: remark,
    })
      .then(function () {
        const app = getApp();
        if (app && app.globalData) app.globalData.historyNeedsRefresh = true;
        that.resetForm();
        wx.showToast({ title: "保存成功", icon: "success", duration: 1200 });
        wx.switchTab({ url: "/pages/history/history" });
      })
      .catch(function (err) {
        const raw = (err && (err.wxErrMsg || err.message)) || "保存失败";
        const msg = err && err.isTimeout
          ? "网络超时：手机未能连上服务器。请切换 Wi‑Fi 后重试。"
          : raw;
        that.setData({ error: msg });
        wx.showModal({
          title: "保存失败",
          content: msg,
          showCancel: false,
        });
      })
      .then(function () {
        that.setData({ loading: false });
      });
  },
});
