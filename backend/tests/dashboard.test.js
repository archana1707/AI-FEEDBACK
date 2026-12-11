const request = require('supertest');
const app = require('../src/app');
const aiService = require('../src/services/aiService');
const { setRedisClientForTest } = require('../src/config/redis');
const {
  getCache,
  setCache,
  invalidateDashboardCache,
} = require('../src/services/cacheService');
const dashboardService = require('../src/services/dashboardService');
const Feedback = require('../src/models/Feedback');

const createMockRedis = () => {
  const store = new Map();
  return {
    status: 'ready',
    store,
    get: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    set: jest.fn(async (key, value) => {
      store.set(key, value);
      return 'OK';
    }),
    scan: jest.fn(async (cursor, _matchFlag, pattern) => {
      const prefix = pattern.replace('*', '');
      const matched = Array.from(store.keys()).filter((k) => k.startsWith(prefix));
      // Simulate multi-step cursor scan when cursor === '0' and keys exist
      if (cursor === '0' && matched.length > 1) {
        return ['1', matched.slice(0, 1)];
      }
      if (cursor === '1') {
        return ['0', matched.slice(1)];
      }
      return ['0', matched];
    }),
    keys: jest.fn(async (pattern) => {
      const prefix = pattern.replace('*', '');
      return Array.from(store.keys()).filter((k) => k.startsWith(prefix));
    }),
    del: jest.fn(async (...keys) => {
      let count = 0;
      for (const k of keys) {
        if (store.delete(k)) count += 1;
      }
      return count;
    }),
  };
};

describe('Dashboard Analytics & Redis Caching API', () => {
  const setupData = async () => {
    const authRes = await request(app).post('/api/auth/register').send({
      name: 'Dashboard Tester',
      email: 'dashboard.tester@example.com',
      password: 'password123',
    });
    const token = authRes.body.data.token;

    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Wireless Earbuds',
        description: 'Noise-canceling earbuds',
        category: 'Audio',
      });

    return { token, productId: prodRes.body.data.product._id };
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('should fetch from MongoDB on miss, store in Redis, serve cached on hit, and return equivalent data', async () => {
    const { token, productId } = await setupData();
    const mockRedis = createMockRedis();
    setRedisClientForTest(mockRedis, true);

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Positive',
      confidence: 0.94,
      keyIssue: 'Crystal clear sound',
      summary: 'Customer loves audio quality.',
    });

    await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Hannah',
        productId,
        category: 'Audio Quality',
        feedbackText: 'The sound quality and ANC are amazing!',
        rating: 5,
      });

    // 1 & 2: First request fetches from MongoDB and stores in Redis
    const firstStatsRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(firstStatsRes.statusCode).toBe(200);
    expect(firstStatsRes.body.data.cached).toBe(false);
    expect(firstStatsRes.body.data.summary.totalFeedback).toBe(1);
    expect(firstStatsRes.body.data.summary.positiveFeedback).toBe(1);
    expect(firstStatsRes.body.data.summary.averageRating).toBe(5);
    expect(mockRedis.set).toHaveBeenCalledWith(
      'dashboard:stats',
      expect.any(String),
      'EX',
      300
    );

    // 3: Second request retrieves cached data with equivalent dashboard payload
    const secondStatsRes = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(secondStatsRes.statusCode).toBe(200);
    expect(secondStatsRes.body.data.cached).toBe(true);
    const { cached: _c1, ...uncachedPayload } = firstStatsRes.body.data;
    const { cached: _c2, ...cachedPayload } = secondStatsRes.body.data;
    expect(cachedPayload).toEqual(uncachedPayload);

    // Sentiment endpoint caching
    const firstSentiment = await request(app)
      .get('/api/dashboard/sentiment')
      .set('Authorization', `Bearer ${token}`);
    expect(firstSentiment.body.data.cached).toBe(false);

    const secondSentiment = await request(app)
      .get('/api/dashboard/sentiment')
      .set('Authorization', `Bearer ${token}`);
    expect(secondSentiment.body.data.cached).toBe(true);
    expect(secondSentiment.body.data.distribution).toEqual(firstSentiment.body.data.distribution);
  });

  test('should work normally from MongoDB when Redis is unavailable or failing', async () => {
    const { token, productId } = await setupData();

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Positive',
      confidence: 0.9,
      keyIssue: 'Great battery',
      summary: 'Battery lasts long.',
    });

    await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Liam',
        productId,
        category: 'Battery',
        feedbackText: 'Battery lasts all week.',
        rating: 5,
      });

    // Case A: Redis disconnected (null)
    setRedisClientForTest(null, false);
    const resNoRedis = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(resNoRedis.statusCode).toBe(200);
    expect(resNoRedis.body.data.cached).toBe(false);
    expect(resNoRedis.body.data.summary.totalFeedback).toBe(1);

    // Case B: Redis client throws errors on get/set/scan/del
    const failingRedis = {
      status: 'ready',
      get: jest.fn().mockRejectedValue(new Error('ETIMEDOUT')),
      set: jest.fn().mockRejectedValue(new Error('ETIMEDOUT')),
      scan: jest.fn().mockRejectedValue(new Error('ETIMEDOUT')),
      del: jest.fn().mockRejectedValue(new Error('ETIMEDOUT')),
    };
    setRedisClientForTest(failingRedis, true);

    const resFailingRedis = await request(app)
      .get('/api/dashboard/stats')
      .set('Authorization', `Bearer ${token}`);

    expect(resFailingRedis.statusCode).toBe(200);
    expect(resFailingRedis.body.data.cached).toBe(false);
    expect(resFailingRedis.body.data.summary.totalFeedback).toBe(1);
  });

  test('should invalidate dashboard caches on create, update, delete, and retry analysis', async () => {
    const { token, productId } = await setupData();
    const mockRedis = createMockRedis();
    setRedisClientForTest(mockRedis, true);

    const analyzeSpy = jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Positive',
      confidence: 0.91,
      keyIssue: 'Smooth pairing',
      summary: 'Pairs easily.',
    });

    // Create feedback invalidates cache
    const createRes = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Mia',
        productId,
        category: 'Connectivity',
        feedbackText: 'Pairs right out of the box.',
        rating: 5,
      });
    const feedbackId = createRes.body.data.feedback._id;
    expect(mockRedis.del).toHaveBeenCalledTimes(1);

    // Warm dashboard cache
    await request(app).get('/api/dashboard/stats').set('Authorization', `Bearer ${token}`);
    expect(mockRedis.store.has('dashboard:stats')).toBe(true);

    // Update feedback invalidates cache
    await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ customerName: 'Mia K.' });
    expect(mockRedis.store.has('dashboard:stats')).toBe(false);

    // Warm again then retry AI analysis invalidates cache
    await request(app).get('/api/dashboard/stats').set('Authorization', `Bearer ${token}`);
    expect(mockRedis.store.has('dashboard:stats')).toBe(true);

    analyzeSpy.mockResolvedValueOnce({
      sentiment: 'Neutral',
      confidence: 0.78,
      keyIssue: 'Average volume',
      summary: 'Acceptable volume level.',
    });

    await request(app)
      .post(`/api/feedback/${feedbackId}/analyze`)
      .set('Authorization', `Bearer ${token}`);
    expect(mockRedis.store.has('dashboard:stats')).toBe(false);

    // Warm again then delete feedback invalidates cache
    await request(app).get('/api/dashboard/stats').set('Authorization', `Bearer ${token}`);
    expect(mockRedis.store.has('dashboard:stats')).toBe(true);

    await request(app)
      .delete(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(mockRedis.store.has('dashboard:stats')).toBe(false);
  });

  test('should keep trend caches for different durations independent and invalidate all via SCAN without deleting unrelated keys', async () => {
    const { token, productId } = await setupData();
    const mockRedis = createMockRedis();
    setRedisClientForTest(mockRedis, true);

    // Seed unrelated Redis keys that must NOT be deleted
    mockRedis.store.set('user:session:123', JSON.stringify({ active: true }));
    mockRedis.store.set('rate_limit:ip:1', '42');

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Positive',
      confidence: 0.9,
      keyIssue: 'Nice design',
      summary: 'Customer likes the design.',
    });

    await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Noah',
        productId,
        category: 'Design',
        feedbackText: 'Looks sleek and modern.',
        rating: 5,
      });

    // Request different trend durations (7, 14, 30, 90, and dynamic 60)
    const r7First = await request(app)
      .get('/api/dashboard/trends?days=7')
      .set('Authorization', `Bearer ${token}`);
    const r30First = await request(app)
      .get('/api/dashboard/trends?days=30')
      .set('Authorization', `Bearer ${token}`);
    const r60First = await request(app)
      .get('/api/dashboard/trends?days=60')
      .set('Authorization', `Bearer ${token}`);

    expect(r7First.body.data.cached).toBe(false);
    expect(r30First.body.data.cached).toBe(false);
    expect(r60First.body.data.cached).toBe(false);

    expect(mockRedis.store.has('dashboard:trends:7')).toBe(true);
    expect(mockRedis.store.has('dashboard:trends:30')).toBe(true);
    expect(mockRedis.store.has('dashboard:trends:60')).toBe(true);

    // Second requests hit independent cache keys
    const r7Second = await request(app)
      .get('/api/dashboard/trends?days=7')
      .set('Authorization', `Bearer ${token}`);
    const r14First = await request(app)
      .get('/api/dashboard/trends?days=14')
      .set('Authorization', `Bearer ${token}`);

    expect(r7Second.body.data.cached).toBe(true);
    expect(r14First.body.data.cached).toBe(false);

    // Invalidate dashboard caches via SCAN
    const invalidated = await invalidateDashboardCache();
    expect(invalidated).toBe(true);
    expect(mockRedis.scan).toHaveBeenCalled();
    expect(mockRedis.keys).not.toHaveBeenCalled();

    // All dashboard:* keys (including dynamic dashboard:trends:60) are gone
    expect(mockRedis.store.has('dashboard:trends:7')).toBe(false);
    expect(mockRedis.store.has('dashboard:trends:14')).toBe(false);
    expect(mockRedis.store.has('dashboard:trends:30')).toBe(false);
    expect(mockRedis.store.has('dashboard:trends:60')).toBe(false);

    // Unrelated Redis keys remain intact
    expect(mockRedis.store.get('user:session:123')).toBe(JSON.stringify({ active: true }));
    expect(mockRedis.store.get('rate_limit:ip:1')).toBe('42');
  });

  test('should handle invalid JSON and falsy valid values safely in cache utilities', async () => {
    const mockRedis = createMockRedis();
    setRedisClientForTest(mockRedis, true);

    // Invalid JSON should return null without throwing
    mockRedis.store.set('dashboard:stats', '{corrupted-json');
    const invalidResult = await getCache('dashboard:stats');
    expect(invalidResult).toBeNull();

    // Valid falsy JSON values (0, false, []) should not be treated as cache misses
    await setCache('test:zero', 0, 120);
    await setCache('test:false', false, 120);
    await setCache('test:empty_arr', [], 120);

    expect(await getCache('test:zero')).toBe(0);
    expect(await getCache('test:false')).toBe(false);
    expect(await getCache('test:empty_arr')).toEqual([]);
  });

  test('should prevent stale cache writes when invalidation occurs during an in-flight MongoDB read', async () => {
    const mockRedis = createMockRedis();
    setRedisClientForTest(mockRedis, true);

    // Simulate Feedback.aggregate pausing while a concurrent mutation invalidates the cache
    const originalAggregate = Feedback.aggregate.bind(Feedback);
    let triggeredInvalidation = false;
    jest.spyOn(Feedback, 'aggregate').mockImplementation(async (...args) => {
      const result = await originalAggregate(...args);
      if (!triggeredInvalidation) {
        triggeredInvalidation = true;
        await invalidateDashboardCache();
      }
      return result;
    });

    const stats = await dashboardService.getDashboardStats();
    expect(stats.cached).toBe(false);
    // Because cache was invalidated mid-query, stale read must NOT be written into Redis
    expect(mockRedis.store.has('dashboard:stats')).toBe(false);
  });
});
