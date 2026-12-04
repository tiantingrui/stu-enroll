const { createEnrollment } = require("../../utils/api");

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
    this.setData({ loading: true, error: "", okMsg: "" });
    try {
      await createEnrollment({
        enrollDate,
        studentName: studentName.trim(),
        enrollType,
        amountYuan: Number(amountYuan),
        lessonCount: lessonCount.trim() === "" ? null : Number(lessonCount),
        paymentMethod: paymentMethod || null,
        remark: remark.trim(),
      });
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
      });
      wx.showToast({ title: "保存成功", icon: "success" });
      setTimeout(() => {
        wx.switchTab({ url: "/pages/history/history" });
      }, 400);
    } catch (err) {
      this.setData({ error: (err && err.message) || "保存失败" });
    } finally {
      this.setData({ loading: false });
    }
  },
});
