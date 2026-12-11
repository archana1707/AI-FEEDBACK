const config = require('../config/env');
const { getRedisClient, isRedisReady } = require('../config/redis');

const DASHBOARD_KEY_PREFIX = 'dashboard:';

const DASHBOARD_CACHE_KEYS = [
  'dashboard:stats',
  'dashboard:sentiment',
  'dashboard:trends:7',
  'dashboard:trends:14',
  'dashboard:trends:30',
  'dashboard:trends:90',
];

// Monotonic version counter used to prevent stale dashboard reads from overwriting
// Redis after a concurrent feedback/product mutation has invalidated the cache.
let dashboardCacheVersion = 0;

const getDashboardCacheVersion = () => dashboardCacheVersion;

const resetDashboardCacheVersion = () => {
  dashboardCacheVersion = 0;
};

const resolveTtl = (ttlSeconds) => {
  const numeric = Number(ttlSeconds);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.floor(numeric);
  }
  return config.redisTtlSeconds > 0 ? config.redisTtlSeconds : 300;
};

const getCache = async (key) => {
  if (!key || !isRedisReady()) {
    return null;
  }

  try {
    const client = getRedisClient();
    const raw = await client.get(key);
    if (raw === null || raw === undefined) {
      return null;
    }

    if (typeof raw !== 'string') {
      return raw;
    }

    try {
      return JSON.parse(raw);
    } catch (parseErr) {
      console.warn(`Redis cached value for key "${key}" is invalid JSON:`, parseErr.message);
      return null;
    }
  } catch (err) {
    console.warn(`Redis GET failed for key "${key}":`, err.message);
    return null;
  }
};

const setCache = async (key, value, ttlSeconds = config.redisTtlSeconds, options = {}) => {
  if (!key || value === undefined || !isRedisReady()) {
    return false;
  }

  if (
    options.expectedVersion !== undefined &&
    options.expectedVersion !== dashboardCacheVersion
  ) {
    return false;
  }

  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) {
      return false;
    }

    // Re-check version right before writing to minimize race window
    if (
      options.expectedVersion !== undefined &&
      options.expectedVersion !== dashboardCacheVersion
    ) {
      return false;
    }

    const client = getRedisClient();
    const ttl = resolveTtl(ttlSeconds);
    await client.set(key, serialized, 'EX', ttl);
    return true;
  } catch (err) {
    console.warn(`Redis SET failed for key "${key}":`, err.message);
    return false;
  }
};

const scanKeysByPattern = async (client, pattern) => {
  const discovered = new Set();

  if (typeof client.scan === 'function') {
    let cursor = '0';
    do {
      const response = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      let nextCursor = '0';
      let batch = [];

      if (Array.isArray(response)) {
        nextCursor = String(response[0]);
        batch = Array.isArray(response[1]) ? response[1] : [];
      } else if (response && typeof response === 'object') {
        nextCursor = String(response.cursor ?? '0');
        batch = Array.isArray(response.keys) ? response.keys : [];
      }

      for (const k of batch) {
        if (typeof k === 'string' && k.startsWith(DASHBOARD_KEY_PREFIX)) {
          discovered.add(k);
        }
      }

      cursor = nextCursor;
    } while (cursor !== '0');

    return Array.from(discovered);
  }

  if (typeof client.scanStream === 'function') {
    await new Promise((resolve, reject) => {
      const stream = client.scanStream({ match: pattern, count: 100 });
      stream.on('data', (keys) => {
        if (Array.isArray(keys)) {
          for (const k of keys) {
            if (typeof k === 'string' && k.startsWith(DASHBOARD_KEY_PREFIX)) {
              discovered.add(k);
            }
          }
        }
      });
      stream.on('end', resolve);
      stream.on('error', reject);
    });
    return Array.from(discovered);
  }

  if (typeof client.keys === 'function') {
    const keys = await client.keys(pattern);
    if (Array.isArray(keys)) {
      for (const k of keys) {
        if (typeof k === 'string' && k.startsWith(DASHBOARD_KEY_PREFIX)) {
          discovered.add(k);
        }
      }
    }
  }

  return Array.from(discovered);
};

const invalidateDashboardCache = async () => {
  // Always bump version on mutation so in-flight MongoDB reads cannot write stale data
  dashboardCacheVersion += 1;

  if (!isRedisReady()) {
    return false;
  }

  try {
    const client = getRedisClient();
    const scannedKeys = await scanKeysByPattern(client, `${DASHBOARD_KEY_PREFIX}*`);
    const keysToDelete = Array.from(new Set([...DASHBOARD_CACHE_KEYS, ...scannedKeys])).filter(
      (k) => typeof k === 'string' && k.startsWith(DASHBOARD_KEY_PREFIX)
    );

    if (keysToDelete.length > 0) {
      await client.del(...keysToDelete);
    }
    return true;
  } catch (err) {
    console.warn('Redis cache invalidation failed:', err.message);
    return false;
  }
};

module.exports = {
  getCache,
  setCache,
  invalidateDashboardCache,
  getDashboardCacheVersion,
  resetDashboardCacheVersion,
  DASHBOARD_CACHE_KEYS,
};
