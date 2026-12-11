const request = require('supertest');
const app = require('../src/app');
const aiService = require('../src/services/aiService');
const config = require('../src/config/env');

describe('AI Sentiment Analysis & Insights API', () => {
  const setupAuthAndProduct = async () => {
    const authRes = await request(app).post('/api/auth/register').send({
      name: 'AI Tester',
      email: 'ai.tester@example.com',
      password: 'password123',
    });
    const token = authRes.body.data.token;

    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Smart Watch',
        description: 'Wearable smartwatch',
        category: 'Wearables',
      });

    return { token, productId: prodRes.body.data.product._id };
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('should classify sentiment and save valid AI results', async () => {
    const { token, productId } = await setupAuthAndProduct();

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValueOnce({
      sentiment: 'Positive',
      confidence: 0.95,
      keyIssue: 'Accurate fitness tracking',
      summary: 'Customer praises accurate step and sleep tracking.',
    });

    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Clara',
        productId,
        category: 'Features',
        feedbackText: 'Heart rate and sleep tracking are super accurate!',
        rating: 5,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.feedback.sentiment).toBe('Positive');
    expect(res.body.data.feedback.confidence).toBe(0.95);
    expect(res.body.data.feedback.analysisStatus).toBe('Completed');
  });

  test('should save feedback with Failed status when AI service fails', async () => {
    const { token, productId } = await setupAuthAndProduct();

    jest
      .spyOn(aiService, 'analyzeFeedback')
      .mockRejectedValueOnce(new Error('LLM API service unavailable'));

    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'David',
        productId,
        category: 'Connectivity',
        feedbackText: 'Bluetooth keeps disconnecting every hour.',
        rating: 2,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.feedback.feedbackText).toBe(
      'Bluetooth keeps disconnecting every hour.'
    );
    expect(res.body.data.feedback.analysisStatus).toBe('Failed');
    expect(res.body.data.feedback.analysisError).toContain('unavailable');
  });

  test('should reject invalid AI response payload and mark analysis as Failed', async () => {
    const { token, productId } = await setupAuthAndProduct();

    jest.spyOn(aiService, 'isAiConfigured').mockReturnValue(true);
    jest.spyOn(aiService, 'generateJsonFromPrompt').mockResolvedValueOnce({
      sentiment: 'Amazing', // invalid enum
      confidence: 1.5, // out of range
      keyIssue: '',
      summary: '',
    });

    const res = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Eva',
        productId,
        category: 'Charging',
        feedbackText: 'Takes forever to charge.',
        rating: 2,
      });

    expect(res.statusCode).toBe(201);
    expect(res.body.data.feedback.analysisStatus).toBe('Failed');
    expect(res.body.data.feedback.sentiment).toBeNull();
  });

  test('should retry AI analysis successfully on failed feedback', async () => {
    const { token, productId } = await setupAuthAndProduct();

    const spy = jest
      .spyOn(aiService, 'analyzeFeedback')
      .mockRejectedValueOnce(new Error('Temporary timeout'))
      .mockResolvedValueOnce({
        sentiment: 'Negative',
        confidence: 0.91,
        keyIssue: 'Slow charging',
        summary: 'Customer complains about slow battery charging.',
      });

    const createRes = await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Frank',
        productId,
        category: 'Charging',
        feedbackText: 'Charging takes more than 3 hours.',
        rating: 2,
      });

    expect(createRes.body.data.feedback.analysisStatus).toBe('Failed');
    const feedbackId = createRes.body.data.feedback._id;

    const retryRes = await request(app)
      .post(`/api/feedback/${feedbackId}/analyze`)
      .set('Authorization', `Bearer ${token}`);

    expect(retryRes.statusCode).toBe(200);
    expect(retryRes.body.data.feedback.analysisStatus).toBe('Completed');
    expect(retryRes.body.data.feedback.sentiment).toBe('Negative');
    expect(retryRes.body.data.feedback.keyIssue).toBe('Slow charging');
    expect(spy).toHaveBeenCalledTimes(2);
  });

  test('should generate AI insights from MongoDB data and handle insufficient feedback', async () => {
    const { token, productId } = await setupAuthAndProduct();

    const emptyInsightsRes = await request(app)
      .get('/api/ai/insights')
      .set('Authorization', `Bearer ${token}`);

    expect(emptyInsightsRes.statusCode).toBe(200);
    expect(emptyInsightsRes.body.data.hasSufficientData).toBe(false);

    jest.spyOn(aiService, 'analyzeFeedback').mockResolvedValue({
      sentiment: 'Negative',
      confidence: 0.9,
      keyIssue: 'Battery drains quickly',
      summary: 'Battery life is below expectations.',
    });

    await request(app)
      .post('/api/feedback')
      .set('Authorization', `Bearer ${token}`)
      .send({
        customerName: 'Grace',
        productId,
        category: 'Battery',
        feedbackText: 'Battery dies by afternoon.',
        rating: 2,
      });

    jest.spyOn(aiService, 'isAiConfigured').mockReturnValue(false);

    const insightsRes = await request(app)
      .get('/api/ai/insights')
      .set('Authorization', `Bearer ${token}`);

    expect(insightsRes.statusCode).toBe(200);
    expect(insightsRes.body.data.hasSufficientData).toBe(true);
    expect(insightsRes.body.data.overallSentiment.total).toBe(1);
    expect(insightsRes.body.data.recurringIssues[0].issue).toBe('Battery drains quickly');

    const prodSummaryRes = await request(app)
      .get(`/api/ai/product/${productId}/summary`)
      .set('Authorization', `Bearer ${token}`);

    expect(prodSummaryRes.statusCode).toBe(200);
    expect(prodSummaryRes.body.data.stats.total).toBe(1);
    expect(prodSummaryRes.body.data.product.name).toBe('Smart Watch');
  });

  describe('LLM Provider Selection & Groq Integration', () => {
    const originalConfig = {
      llmProvider: config.llmProvider,
      llmApiKey: config.llmApiKey,
      llmModel: config.llmModel,
      llmBaseUrl: config.llmBaseUrl,
    };

    afterEach(() => {
      config.llmProvider = originalConfig.llmProvider;
      config.llmApiKey = originalConfig.llmApiKey;
      config.llmModel = originalConfig.llmModel;
      config.llmBaseUrl = originalConfig.llmBaseUrl;
    });

    test('should call Groq chat completions API with Bearer auth and json_object format when provider is groq', async () => {
      config.llmProvider = 'groq';
      config.llmApiKey = 'test-dummy-groq-key';
      config.llmModel = 'llama-3.3-70b-versatile';

      const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  sentiment: 'Negative',
                  confidence: 0.93,
                  keyIssue: 'Slow Bluetooth sync',
                  summary: 'Customer reports delayed Bluetooth pairing.',
                }),
              },
            },
          ],
        }),
      });

      const result = await aiService.analyzeFeedback({
        feedbackText: 'Bluetooth takes 2 minutes to sync every morning.',
        productName: 'Smart Watch',
        category: 'Connectivity',
        rating: 2,
      });

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [endpoint, options] = fetchSpy.mock.calls[0];
      expect(endpoint).toBe('https://api.groq.com/openai/v1/chat/completions');
      expect(options.method).toBe('POST');
      expect(options.headers.Authorization).toBe('Bearer test-dummy-groq-key');

      const parsedBody = JSON.parse(options.body);
      expect(parsedBody.model).toBe('llama-3.3-70b-versatile');
      expect(parsedBody.response_format).toEqual({ type: 'json_object' });

      expect(result).toEqual({
        sentiment: 'Negative',
        confidence: 0.93,
        keyIssue: 'Slow Bluetooth sync',
        summary: 'Customer reports delayed Bluetooth pairing.',
      });
    });

    test('should handle Groq API errors and empty content gracefully', async () => {
      config.llmProvider = 'groq';
      config.llmApiKey = 'test-dummy-groq-key';
      config.llmModel = 'llama-3.1-8b-instant';

      jest.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        text: async () => 'Rate limit exceeded',
      });

      await expect(aiService.generateJsonFromPrompt('Test prompt')).rejects.toThrow(
        'Groq API error (429): Rate limit exceeded'
      );

      jest.spyOn(global, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: async () => ({ choices: [{ message: { content: '' } }] }),
      });

      await expect(aiService.generateJsonFromPrompt('Test prompt')).rejects.toThrow(
        'Groq API returned no content'
      );
    });

    test('should route explicitly to openai and gemini providers and reject unsupported provider', async () => {
      config.llmApiKey = 'test-dummy-key';

      config.llmProvider = 'openai';
      config.llmModel = 'gpt-4o-mini';
      config.llmBaseUrl = '';
      const fetchSpy = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            choices: [{ message: { content: '{"ok":true}' } }],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
          }),
        });

      await aiService.generateJsonFromPrompt('Test OpenAI');
      expect(fetchSpy.mock.calls[0][0]).toBe('https://api.openai.com/v1/chat/completions');

      config.llmProvider = 'gemini';
      config.llmModel = 'gemini-2.0-flash';
      await aiService.generateJsonFromPrompt('Test Gemini');
      expect(fetchSpy.mock.calls[1][0]).toContain(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent'
      );

      config.llmProvider = 'unknown-provider';
      await expect(aiService.generateJsonFromPrompt('Test Unknown')).rejects.toThrow(
        'Unsupported LLM provider: unknown-provider'
      );
    });
  });
});

