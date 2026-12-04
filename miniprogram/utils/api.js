const CACHE_KEY = "mp_enrollments_cache_v1";
const CACHE_MAX_AGE_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20000;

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
  try {
    wx.setStorageSync("mp_session", token || "");
  } catch (e) {
    /* ignore storage errors — memory session still set below */
  }
  const app = getAppSafe();
  if (app && app.globalData) app.globalData.mpSession = token || "";
}

function sessionHeader() {
  const app = getAppSafe();
  const mem =
    app && app.globalData && app.globalData.mpSession
      ? app.globalData.mpSession
      : "";
  return mem || getSession();
}

let loginInflight = null;
let prefetchInflight = null;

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
      timeout: REQUEST_TIMEOUT_MS,
      // Do NOT set enableHttp2/enableQuic — they break requests on many
      // experience-version devices and surface as "save failed" / hangs.
      header: Object.assign(
        {
          "Content-Type": "application/json",
          "X-MP-Session": sessionHeader(),
        },
        header || {},
      ),
      success(res) {
        const hdr = res.header || res.headers || {};
        const etag =
          hdr.ETag || hdr.etag || hdr.Etag || hdr["ETag"] || "";
        if (res.statusCode === 304) {
          resolve({ notModified: true, statusCode: 304, etag });
          return;
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const body =
            res.data && typeof res.data === "object" ? res.data : { raw: res.data };
          if (etag) body._etag = etag;
          resolve(body);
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
        const msg =
          (err && (err.errMsg || err.message)) || "网络请求失败";
        reject(new Error(msg));
      },
    });
  });
}

function request(opts, retried) {
  return rawRequest(opts).catch((err) => {
    if (err && err.statusCode === 401 && !retried) {
      setSession("");
      return login({ includeList: false }).then(() => request(opts, true));
    }
    return Promise.reject(err);
  });
}

function ensureSession() {
  if (sessionHeader()) {
    return Promise.resolve({ ok: true, cached: true });
  }
  return login({ includeList: false });
}

function wxLoginCode() {
  return new Promise((resolve, reject) => {
    wx.login({
      success(loginRes) {
        const code = loginRes && loginRes.code ? String(loginRes.code) : "";
        if (!code) {
          reject(new Error("微信登录未返回 code，请重试"));
          return;
        }
        // Never fall back to "devtools" against production WeChat — that
        // always returns invalid code and blocks save/list.
        resolve(code);
      },
      fail(err) {
        reject(
          new Error(
            (err && (err.errMsg || err.message)) || "微信登录失败，请重试",
          ),
        );
      },
    });
  });
}

/**
 * Login once. When includeList is true, session POST also returns the first
 * history page (one round trip for cold start).
 */
function login(options) {
  const includeList = !!(options && options.includeList);
  if (loginInflight && !includeList) return loginInflight;

  const run = wxLoginCode()
    .then((code) =>
      rawRequest({
        path: "/api/mp/session",
        method: "POST",
        data: { code, includeList },
      }),
    )
    .then((data) => {
      if (!data || !data.session) {
        throw new Error((data && data.error) || "登录未返回会话");
      }
      setSession(data.session);
      if (includeList && Array.isArray(data.items)) {
        writeListCache({
          items: data.items,
          total: data.total,
          sampleData: data.sampleData,
          etag: data._etag || "",
        });
      }
      return data;
    });

  if (!includeList) {
    loginInflight = run.finally(() => {
      loginInflight = null;
    });
    return loginInflight;
  }
  return run;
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
  if (app && app.globalData) {
    app.globalData.listCache = entry;
  }
  try {
    wx.setStorageSync(CACHE_KEY, entry);
  } catch (e) {
    /* storage full — keep memory only */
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
  const hay = [
    row.student_name,
    row.remark,
    row.enroll_type,
    row.payment_method,
  ]
    .map((v) => String(v || "").toLowerCase())
    .join("\n");
  return hay.indexOf(needle) !== -1;
}

function filterCached(q) {
  const cache = getMemoryCache();
  if (!cache || !Array.isArray(cache.items)) return null;
  const items = q
    ? cache.items.filter((row) => matchesQuery(row, q))
    : cache.items;
  return {
    items,
    total: q ? items.length : cache.total || items.length,
    sampleData: Boolean(cache.sampleData),
    fromCache: true,
    stale: Date.now() - (cache.at || 0) > CACHE_MAX_AGE_MS,
  };
}

function listEnrollments(q, options) {
  const params = [];
  const trimmed = q && String(q).trim();
  if (trimmed) params.push(`q=${encodeURIComponent(trimmed)}`);
  if (options && options.offset) params.push(`offset=${options.offset}`);
  const query = params.length ? `?${params.join("&")}` : "";
  const cache = !trimmed ? getMemoryCache() : null;
  const headers = {};
  if (cache && cache.etag && !trimmed) {
    headers["If-None-Match"] = cache.etag;
  }

  return ensureSession().then(() =>
    request({
      path: `/api/mp/enrollments${query}`,
      method: "GET",
      header: headers,
    }).then((data) => {
      if (data && data.notModified && cache) {
        return {
          items: cache.items,
          total: cache.total,
          sampleData: cache.sampleData,
          fromCache: true,
          notModified: true,
        };
      }
      if (!trimmed && data && Array.isArray(data.items)) {
        writeListCache({
          items: data.items,
          total: data.total,
          sampleData: data.sampleData,
          etag: data._etag || data.etag || "",
        });
      }
      return data;
    }),
  );
}

/** Cold-start: one wx.login + one POST that returns session and list. */
function prefetchList() {
  if (prefetchInflight) return prefetchInflight;
  const cached = getMemoryCache();
  if (cached && Array.isArray(cached.items) && sessionHeader()) {
    // Already warm — refresh in background without blocking.
    prefetchInflight = listEnrollments("")
      .catch((err) => {
        console.warn("prefetch refresh", err);
        return cached;
      })
      .finally(() => {
        prefetchInflight = null;
      });
    return prefetchInflight;
  }
  prefetchInflight = login({ includeList: true })
    .catch((err) => {
      console.warn("prefetch bootstrap", err);
      return null;
    })
    .finally(() => {
      prefetchInflight = null;
    });
  return prefetchInflight;
}

function createEnrollment(body) {
  return ensureSession()
    .then(() =>
      request({ path: "/api/mp/enrollments", method: "POST", data: body }),
    )
    .then((data) => {
      const cache = getMemoryCache();
      if (data && data.item) {
        const items =
          cache && Array.isArray(cache.items) ? cache.items.slice() : [];
        items.unshift(data.item);
        writeListCache({
          items,
          total: (cache && cache.total ? cache.total : items.length - 1) + 1,
          sampleData: cache ? cache.sampleData : false,
          etag: "",
        });
      } else {
        invalidateListCache();
      }
      return data;
    });
}

module.exports = {
  ensureSession,
  listEnrollments,
  createEnrollment,
  getSession,
  prefetchList,
  filterCached,
  getMemoryCache,
  invalidateListCache,
  writeListCache,
  login,
};
