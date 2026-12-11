const request = require('supertest');
const app = require('../src/app');
const aiService = require('../src/services/aiService');

describe('Feedback CRUD, Filtering & AI Reanalysis API', () => {
  const setupUserAndProducts = async () => {
    const authRes = await request(app).post('/api/auth/register').send({
      name: 'Feedback Tester',
      email: 'feedback.tester@example.com',
      password: 'password123',
    });
    const token = authRes.body.data.token;

    const p1 = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Smart Watch',
        description: 'Wearable smartwatch',
        category: 'Hardware',
      });

    const p2 = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Mobile App',
        description: 'Companion iOS/Android app',
        category: 'Software',
      });

    return {
      token,
      product1Id: p1.body.data.product._id,
      product2Id: p2.body.data.product._id,
    };
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('should create feedback successfully and trigger AI analysis', async () => {
    const { token, product1Id } = await setupUserAndProducts();

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValueOnce({
      sentiment: 'Negative',
      confidence: 0.92,
      keyIssue: 'Battery drains quickly',
      summary: 'Customer reports poor battery performance',
    });

    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'John Doe',
        productId: product1Id,
        category: 'Battery',
        feedbackText: 'The battery drains within 4 hours of normal usage.',
        rating: 2,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.feedback.sentiment).toBe('Negative');
    expect(res.body.data.feedback.confidence).toBe(0.92);
    expect(res.body.data.feedback.keyIssue).toBe('Battery drains quickly');
    expect(res.body.data.feedback.analysisStatus).toBe('Completed');
  });

  test('should reject invalid feedback input', async () => {
    const { token, product1Id } = await setupUserAndProducts();

    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: '',
        productId: product1Id,
        category: 'Battery',
        feedbackText: '',
        rating: 8,
      });

    expect(res.statusCode).toBe(400);
    expect(res.body.success).toBe(false);
  });

  test('should retrieve, filter by product and category, update, and delete feedback', async () => {
    const { token, product1Id, product2Id } = await setupUserAndProducts();

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Positive',
      confidence: 0.89,
      keyIssue: 'Great user interface',
      summary: 'Customer loves the clean interface',
    });

    const fb1 = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Jane Smith',
        productId: product1Id,
        category: 'Design',
        feedbackText: 'Sleek design and comfortable strap.',
        rating: 5,
      });

    await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Bob Lee',
        productId: product2Id,
        category: 'Performance',
        feedbackText: 'App loads super fast.',
        rating: 5,
      });

    const productFilterRes = await request(app)
      .get(`/api/feedback?productId=${product1Id}`)
      .set('Authorization', `Bearer ${token}`);

    expect(productFilterRes.statusCode).toBe(200);
    expect(productFilterRes.body.data.items).toHaveLength(1);
    expect(productFilterRes.body.data.items[0].customerName).toBe('Jane Smith');

    const categoryFilterRes = await request(app)
      .get('/api/feedback?category=Performance')
      .set('Authorization', `Bearer ${token}`);

    expect(categoryFilterRes.statusCode).toBe(200);
    expect(categoryFilterRes.body.data.items).toHaveLength(1);
    expect(categoryFilterRes.body.data.items[0].customerName).toBe('Bob Lee');

    const feedbackId = fb1.body.data.feedback._id;
    const updateRes = await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 4, customerName: 'Jane S.' });

    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.data.feedback.rating).toBe(4);
    expect(updateRes.body.data.feedback.customerName).toBe('Jane S.');

    const deleteRes = await request(app)
      .delete(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(deleteRes.statusCode).toBe(200);

    const getDeleted = await request(app)
      .get(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(getDeleted.statusCode).toBe(404);
  });

  test('should trigger AI reanalysis when rating, category, product, or feedbackText changes, and skip when only customerName changes', async () => {
    const { token, product1Id, product2Id } = await setupUserAndProducts();

    const analyzeSpy = jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Positive',
      confidence: 0.9,
      keyIssue: 'Good build',
      summary: 'Positive initial feedback.',
    });

    const createRes = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Olivia',
        productId: product1Id,
        category: 'Hardware',
        feedbackText: 'Works well overall.',
        rating: 4,
      });

    const feedbackId = createRes.body.data.feedback._id;
    expect(analyzeSpy).toHaveBeenCalledTimes(1);

    // 13. Changing ONLY customerName must NOT trigger AI reanalysis
    const nameOnlyRes = await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ customerName: 'Olivia M.' });
    expect(nameOnlyRes.statusCode).toBe(200);
    expect(nameOnlyRes.body.data.feedback.customerName).toBe('Olivia M.');
    expect(analyzeSpy).toHaveBeenCalledTimes(1);

    // 9. Changing rating triggers AI reanalysis
    analyzeSpy.mockResolvedValueOnce({
      sentiment: 'Negative',
      confidence: 0.85,
      keyIssue: 'Low rating concern',
      summary: 'Rating lowered by customer.',
    });
    const ratingRes = await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 2 });
    expect(ratingRes.statusCode).toBe(200);
    expect(ratingRes.body.data.feedback.sentiment).toBe('Negative');
    expect(analyzeSpy).toHaveBeenCalledTimes(2);

    // 10. Changing category triggers AI reanalysis
    analyzeSpy.mockResolvedValueOnce({
      sentiment: 'Neutral',
      confidence: 0.77,
      keyIssue: 'Battery check',
      summary: 'Category shifted to Battery.',
    });
    const categoryRes = await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ category: 'Battery' });
    expect(categoryRes.statusCode).toBe(200);
    expect(categoryRes.body.data.feedback.sentiment).toBe('Neutral');
    expect(analyzeSpy).toHaveBeenCalledTimes(3);

    // 11. Changing product triggers AI reanalysis
    analyzeSpy.mockResolvedValueOnce({
      sentiment: 'Positive',
      confidence: 0.88,
      keyIssue: 'App stability',
      summary: 'Reassigned to Mobile App.',
    });
    const productRes = await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ productId: product2Id });
    expect(productRes.statusCode).toBe(200);
    expect(productRes.body.data.feedback.productId.name).toBe('Mobile App');
    expect(productRes.body.data.feedback.sentiment).toBe('Positive');
    expect(analyzeSpy).toHaveBeenCalledTimes(4);

    // 12. Changing feedbackText triggers AI reanalysis (and preserves previous AI fields on failure)
    analyzeSpy.mockRejectedValueOnce(new Error('LLM temporarily unavailable'));
    const textFailRes = await request(app)
      .put(`/api/feedback/${feedbackId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ feedbackText: 'Actually the app crashes on launch now.' });
    expect(textFailRes.statusCode).toBe(200);
    expect(analyzeSpy).toHaveBeenCalledTimes(5);
    expect(textFailRes.body.data.feedback.analysisStatus).toBe('Failed');
    // Previous AI fields remain preserved while analysisStatus is Failed
    expect(textFailRes.body.data.feedback.sentiment).toBe('Positive');
    expect(textFailRes.body.data.feedback.keyIssue).toBe('App stability');
  });
});
