const Redis = require('ioredis');
const config = require('./env');

let redisClient = null;
let redisReady = false;
let errorLogged = false;

const initRedis = (url = config.redisUrl) => {
  if (!url || config.nodeEnv === 'test') {
    return null;
  }

  if (redisClient) {
    return redisClient;
  }

  try {
    const isTls = typeof url === 'string' && url.trim().toLowerCase().startsWith('rediss://');

    redisClient = new Redis(url, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 10000,
      family: 0,
      ...(isTls ? { tls: {} } : {}),
      retryStrategy(times) {
        return Math.min(times * 1000, 30000);
      },
    });

    redisClient.on('ready', () => {
      redisReady = true;
      errorLogged = false;
      console.log('Redis connected and ready');
    });

    redisClient.on('reconnecting', () => {
      redisReady = false;
    });

    redisClient.on('error', (err) => {
      redisReady = false;
      if (!errorLogged) {
        console.warn('Redis unavailable, falling back to MongoDB:', err.message);
        errorLogged = true;
      }
    });

    redisClient.on('close', () => {
      redisReady = false;
    });

    redisClient.on('end', () => {
      redisReady = false;
    });

    redisClient.connect().catch(() => {
      redisReady = false;
    });

    return redisClient;
  } catch (_err) {
    redisReady = false;
    return null;
  }
};

const getRedisClient = () => redisClient;

const isRedisReady = () => {
  if (!redisClient || !redisReady) {
    return false;
  }
  if (redisClient.status && redisClient.status !== 'ready') {
    return false;
  }
  return true;
};

const setRedisClientForTest = (client, ready = true) => {
  redisClient = client;
  redisReady = ready;
};

const closeRedis = async () => {
  if (redisClient && typeof redisClient.quit === 'function') {
    try {
      await redisClient.quit();
    } catch (_err) {
      if (typeof redisClient.disconnect === 'function') {
        redisClient.disconnect();
      }
    }
  } else if (redisClient && typeof redisClient.disconnect === 'function') {
    redisClient.disconnect();
  }
  redisClient = null;
  redisReady = false;
};

module.exports = {
  initRedis,
  getRedisClient,
  isRedisReady,
  setRedisClientForTest,
  closeRedis,
};
