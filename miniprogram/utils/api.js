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

function rawRequest({ path, method = "GET", data, header }) {
  const base = apiBase();
  if (!base) {
    return Promise.reject(new Error("未配置 apiBase"));
  }
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${base}${path}`,
      method,
      data,
      header: Object.assign(
        {
          "Content-Type": "application/json",
          "X-MP-Session": getSession(),
        },
        header || {},
      ),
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

/**
 * Authenticated request. Uses cached session; only re-logins on 401
 * (avoids an extra GET /api/mp/session on every list/search).
 */
function request(opts, retried) {
  return rawRequest(opts).catch((err) => {
    if (err && err.statusCode === 401 && !retried) {
      setSession("");
      return login().then(() => request(opts, true));
    }
    return Promise.reject(err);
  });
}

function ensureSession() {
  if (getSession()) {
    return Promise.resolve({ ok: true, cached: true });
  }
  return login();
}

function login() {
  return new Promise((resolve, reject) => {
    wx.login({
      success(loginRes) {
        const code = loginRes.code || "devtools";
        rawRequest({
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

function listEnrollments(q, options) {
  const params = [];
  const trimmed = q && String(q).trim();
  if (trimmed) params.push(`q=${encodeURIComponent(trimmed)}`);
  if (options && options.offset) params.push(`offset=${options.offset}`);
  const query = params.length ? `?${params.join("&")}` : "";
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
