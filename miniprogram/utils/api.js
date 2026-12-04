const CACHE_KEY = "mp_enrollments_cache_v1";
const CACHE_MAX_AGE_MS = 5 * 60 * 1000;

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
  try {
    return wx.getStorageSync("mp_session") || "";
  } catch (e) {
    return "";
  }
}

function setSession(token) {
  const value = token || "";
  const app = getAppSafe();
  if (app && app.globalData) app.globalData.mpSession = value;
  try {
    wx.setStorageSync("mp_session", value);
  } catch (e) {
    /* ignore */
  }
}

function sessionHeader() {
  const app = getAppSafe();
  if (app && app.globalData && app.globalData.mpSession) {
    return app.globalData.mpSession;
  }
  return getSession();
}

let loginInflight = null;
let prefetchInflight = null;

/** Fire-and-forget GET beacon — shows up in Vercel logs even when POST fails. */
function diag(stage, msg, extra) {
  const base = apiBase();
  if (!base) return;
  const q = [
    "stage=" + encodeURIComponent(String(stage || "").slice(0, 64)),
    "msg=" + encodeURIComponent(String(msg || "").slice(0, 180)),
    "x=" + encodeURIComponent(String(extra || "").slice(0, 80)),
  ].join("&");
  try {
    wx.request({
      url: base + "/api/mp/diag?" + q,
      method: "GET",
      success() {},
      fail() {},
    });
  } catch (e) {
    /* ignore */
  }
}

function rawRequest({ path, method, data, header }) {
  const base = apiBase();
  if (!base) {
    return Promise.reject(new Error("未配置 apiBase"));
  }
  const verb = (method || "GET").toUpperCase();
  const hdr = Object.assign(
    {
      "content-type": "application/json",
      "X-MP-Session": sessionHeader(),
    },
    header || {},
  );

  // Explicit JSON string for POST — some WeChat bases otherwise send
  // x-www-form-urlencoded and never hit our JSON parser cleanly.
  let payload = data;
  if (verb !== "GET" && verb !== "HEAD" && data != null && typeof data === "object") {
    try {
      payload = JSON.stringify(data);
    } catch (e) {
      return Promise.reject(new Error("请求数据无法序列化"));
    }
  }

  return new Promise(function (resolve, reject) {
    wx.request({
      url: base + path,
      method: verb,
      data: payload,
      header: hdr,
      success(res) {
        const status = res.statusCode || 0;
        let body = res.data;
        if (typeof body === "string") {
          try {
            body = JSON.parse(body);
          } catch (e) {
            body = { raw: body };
          }
        }
        if (status === 304) {
          resolve({ notModified: true, statusCode: 304 });
          return;
        }
        if (status >= 200 && status < 300) {
          resolve(body && typeof body === "object" ? body : { raw: body });
          return;
        }
        const msg =
          (body && body.error) || "请求失败(" + status + ")";
        const err = new Error(msg);
        err.statusCode = status;
        err.data = body;
        reject(err);
      },
      fail(err) {
        const msg =
          (err && (err.errMsg || err.message)) || "网络请求失败";
        diag("wx_fail", msg, path);
        reject(new Error(msg));
      },
    });
  });
}

function request(opts, retried) {
  return rawRequest(opts).catch(function (err) {
    if (err && err.statusCode === 401 && !retried) {
      setSession("");
      diag("relogin", err.message || "401", opts && opts.path);
      return login().then(function () {
        return request(opts, true);
      });
    }
    return Promise.reject(err);
  });
}

function ensureSession() {
  if (sessionHeader()) {
    return Promise.resolve({ ok: true, cached: true });
  }
  return login();
}

function wxLoginCode() {
  return new Promise(function (resolve, reject) {
    wx.login({
      success(loginRes) {
        const code = loginRes && loginRes.code ? String(loginRes.code) : "";
        if (!code) {
          diag("login_no_code", "empty");
          reject(new Error("微信登录未返回 code，请重试"));
          return;
        }
        resolve(code);
      },
      fail(err) {
        const msg =
          (err && (err.errMsg || err.message)) || "微信登录失败";
        diag("login_fail", msg);
        reject(new Error(msg));
      },
    });
  });
}

function login(options) {
  const includeList = !!(options && options.includeList);
  if (loginInflight) {
    return loginInflight.then(function (data) {
      if (includeList && data && !data.items) {
        return listEnrollments("").then(function (list) {
          return Object.assign({}, data, list);
        });
      }
      return data;
    });
  }

  loginInflight = wxLoginCode()
    .then(function (code) {
      diag("login_code", "ok", String(code).slice(0, 8));
      return rawRequest({
        path: "/api/mp/session",
        method: "POST",
        data: { code: code, includeList: includeList },
      });
    })
    .then(function (data) {
      if (!data || !data.session) {
        diag("login_no_session", (data && data.error) || "none");
        throw new Error((data && data.error) || "登录未返回会话");
      }
      setSession(data.session);
      diag("login_ok", "session", String(data.total != null ? data.total : ""));
      if (includeList && Array.isArray(data.items)) {
        writeListCache({
          items: data.items,
          total: data.total,
          sampleData: data.sampleData,
          etag: "",
        });
      }
      return data;
    })
    .finally(function () {
      loginInflight = null;
    });

  return loginInflight;
}

function readListCache() {
  try {
    const raw = wx.getStorageSync(CACHE_KEY);
    if (!raw || typeof raw !== "object") return null;
    return raw;
  } catch (e) {
    return null;
  }
}

function writeListCache(payload) {
  const app = getAppSafe();
  const entry = {
    at: Date.now(),
    etag: payload.etag || "",
    total: payload.total || 0,
    sampleData: Boolean(payload.sampleData),
    items: payload.items || [],
  };
  if (app && app.globalData) app.globalData.listCache = entry;
  try {
    wx.setStorageSync(CACHE_KEY, entry);
  } catch (e) {
    /* ignore */
  }
  return entry;
}

function getMemoryCache() {
  const app = getAppSafe();
  if (app && app.globalData && app.globalData.listCache) {
    return app.globalData.listCache;
  }
  return readListCache();
}

function invalidateListCache() {
  const app = getAppSafe();
  if (app && app.globalData) app.globalData.listCache = null;
  try {
    wx.removeStorageSync(CACHE_KEY);
  } catch (e) {
    /* ignore */
  }
}

function matchesQuery(row, q) {
  if (!q) return true;
  const needle = String(q).trim().toLowerCase();
  if (!needle) return true;
  const hay = [row.student_name, row.remark, row.enroll_type, row.payment_method]
    .map(function (v) {
      return String(v || "").toLowerCase();
    })
    .join("\n");
  return hay.indexOf(needle) !== -1;
}

function filterCached(q) {
  const cache = getMemoryCache();
  if (!cache || !Array.isArray(cache.items)) return null;
  const items = q
    ? cache.items.filter(function (row) {
        return matchesQuery(row, q);
      })
    : cache.items;
  return {
    items: items,
    total: q ? items.length : cache.total || items.length,
    sampleData: Boolean(cache.sampleData),
    fromCache: true,
    stale: Date.now() - (cache.at || 0) > CACHE_MAX_AGE_MS,
  };
}

function listEnrollments(q) {
  const params = [];
  const trimmed = q && String(q).trim();
  if (trimmed) params.push("q=" + encodeURIComponent(trimmed));
  const query = params.length ? "?" + params.join("&") : "";
  return ensureSession().then(function () {
    return request({
      path: "/api/mp/enrollments" + query,
      method: "GET",
    }).then(function (data) {
      if (!trimmed && data && Array.isArray(data.items)) {
        writeListCache({
          items: data.items,
          total: data.total,
          sampleData: data.sampleData,
          etag: "",
        });
      }
      return data;
    });
  });
}

function prefetchList() {
  if (prefetchInflight) return prefetchInflight;
  diag("boot", "prefetch");
  prefetchInflight = login({ includeList: true })
    .catch(function (err) {
      diag("boot_fail", (err && err.message) || "err");
      return null;
    })
    .finally(function () {
      prefetchInflight = null;
    });
  return prefetchInflight;
}

function createEnrollment(body) {
  diag("save_start", body && body.studentName);
  return ensureSession()
    .then(function () {
      diag("save_session", "ok");
      return request({
        path: "/api/mp/enrollments",
        method: "POST",
        data: body,
      });
    })
    .then(function (data) {
      diag("save_ok", data && data.item && data.item.id);
      const cache = getMemoryCache();
      if (data && data.item) {
        const items =
          cache && Array.isArray(cache.items) ? cache.items.slice() : [];
        items.unshift(data.item);
        writeListCache({
          items: items,
          total: (cache && cache.total ? cache.total : items.length - 1) + 1,
          sampleData: cache ? cache.sampleData : false,
          etag: "",
        });
      } else {
        invalidateListCache();
      }
      return data;
    })
    .catch(function (err) {
      diag("save_fail", (err && err.message) || "err");
      return Promise.reject(err);
    });
}

module.exports = {
  ensureSession: ensureSession,
  listEnrollments: listEnrollments,
  createEnrollment: createEnrollment,
  getSession: getSession,
  prefetchList: prefetchList,
  filterCached: filterCached,
  getMemoryCache: getMemoryCache,
  invalidateListCache: invalidateListCache,
  writeListCache: writeListCache,
  login: login,
  diag: diag,
};
