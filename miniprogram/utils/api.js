function getAppSafe() {
  try {
    return getApp();
  } catch (e) {
    return null;
  }
}

function apiBase() {
  const app = getAppSafe();
  return (app && app.globalData && app.globalData.apiBase) || "";
}

function getSession() {
  return wx.getStorageSync("mp_session") || "";
}

function setSession(token) {
  wx.setStorageSync("mp_session", token || "");
}

function request({ path, method = "GET", data }) {
  const base = apiBase();
  if (!base) {
    return Promise.reject(new Error("未配置 apiBase"));
  }
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${base}${path}`,
      method,
      data,
      header: {
        "Content-Type": "application/json",
        "X-MP-Session": getSession(),
      },
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
          return;
        }
        const msg =
          (res.data && res.data.error) || `请求失败(${res.statusCode})`;
        const err = new Error(msg);
        err.statusCode = res.statusCode;
        err.data = res.data;
        reject(err);
      },
      fail(err) {
        reject(err);
      },
    });
  });
}

function ensureSession() {
  if (getSession()) {
    return request({ path: "/api/mp/session", method: "GET" }).then((data) => {
      if (data && data.ok) return data;
      setSession("");
      return login();
    });
  }
  return login();
}

function login() {
  return new Promise((resolve, reject) => {
    wx.login({
      success(loginRes) {
        const code = loginRes.code || "devtools";
        request({
          path: "/api/mp/session",
          method: "POST",
          data: { code },
        })
          .then((data) => {
            if (data && data.session) setSession(data.session);
            resolve(data);
          })
          .catch(reject);
      },
      fail(err) {
        reject(err);
      },
    });
  });
}

function listEnrollments(q) {
  const query = q && String(q).trim() ? `?q=${encodeURIComponent(String(q).trim())}` : "";
  return ensureSession().then(() =>
    request({ path: `/api/mp/enrollments${query}`, method: "GET" }),
  );
}

function createEnrollment(body) {
  return ensureSession().then(() =>
    request({ path: "/api/mp/enrollments", method: "POST", data: body }),
  );
}

module.exports = {
  ensureSession,
  listEnrollments,
  createEnrollment,
  getSession,
};
