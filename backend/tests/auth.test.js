const request = require('supertest');
const app = require('../src/app');

describe('Authentication API', () => {
  const sampleUser = {
    name: 'Alice Johnson',
    email: 'alice@example.com',
    password: 'password123',
  };

  test('should register a new user successfully', async () => {
    const res = await request(app).post('/api/auth/register').send(sampleUser);

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.email).toBe(sampleUser.email);
    expect(res.body.data.user.password).toBeUndefined();
  });

  test('should reject registration with duplicate email', async () => {
    await request(app).post('/api/auth/register').send(sampleUser);
    const res = await request(app).post('/api/auth/register').send(sampleUser);

    expect(res.statusCode).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('should login an existing user successfully', async () => {
    await request(app).post('/api/auth/register').send(sampleUser);

    const res = await request(app).post('/api/auth/login').send({
      email: sampleUser.email,
      password: sampleUser.password,
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeDefined();
    expect(res.body.data.user.name).toBe(sampleUser.name);
  });

  test('should reject invalid login credentials', async () => {
    await request(app).post('/api/auth/register').send(sampleUser);

    const res = await request(app).post('/api/auth/login').send({
      email: sampleUser.email,
      password: 'wrongpassword',
    });

    expect(res.statusCode).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('should block unauthorized requests to protected routes', async () => {
    const endpoints = [
      '/api/products',
      '/api/feedback',
      '/api/dashboard/stats',
      '/api/ai/insights',
      '/api/auth/me',
    ];

    for (const endpoint of endpoints) {
      const res = await request(app).get(endpoint);
      expect(res.statusCode).toBe(401);
      expect(res.body.success).toBe(false);
    }
  });
});

