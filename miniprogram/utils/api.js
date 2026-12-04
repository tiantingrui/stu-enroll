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
  return wx.getStorageSync("mp_session") || "";
}

function setSession(token) {
  wx.setStorageSync("mp_session", token || "");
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
      enableHttp2: true,
      enableQuic: true,
      header: Object.assign(
        {
          "Content-Type": "application/json",
          "X-MP-Session": getSession(),
        },
        header || {},
      ),
      success(res) {
        const header = res.header || res.headers || {};
        const etag =
          header.ETag || header.etag || header.Etag || header["ETag"] || "";
        if (res.statusCode === 304) {
          resolve({ notModified: true, statusCode: 304, etag });
          return;
        }
        if (res.statusCode >= 200 && res.statusCode < 300) {
          const body = res.data && typeof res.data === "object" ? res.data : {};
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
        reject(err);
      },
    });
  });
}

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
  if (loginInflight) return loginInflight;
  loginInflight = new Promise((resolve, reject) => {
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
  }).finally(() => {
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
  const items = q ? cache.items.filter((row) => matchesQuery(row, q)) : cache.items;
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

/**
 * Warm session + unfiltered list so history can paint from memory.
 */
function prefetchList() {
  if (prefetchInflight) return prefetchInflight;
  prefetchInflight = ensureSession()
    .then(() => listEnrollments(""))
    .catch((err) => {
      console.warn("prefetch list", err);
      return null;
    })
    .finally(() => {
      prefetchInflight = null;
    });
  return prefetchInflight;
}

function createEnrollment(body) {
  return ensureSession().then(() =>
    request({ path: "/api/mp/enrollments", method: "POST", data: body }).then(
      (data) => {
        // Keep local cache coherent without waiting for another full list round-trip.
        const cache = getMemoryCache();
        if (data && data.item) {
          const items = cache && Array.isArray(cache.items) ? cache.items.slice() : [];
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
      },
    ),
  );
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
};
