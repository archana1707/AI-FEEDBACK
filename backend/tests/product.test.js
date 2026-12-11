const request = require('supertest');
const app = require('../src/app');

describe('Products API', () => {
  const getAuthToken = async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Product Tester',
      email: 'product.tester@example.com',
      password: 'password123',
    });
    return res.body.data.token;
  };

  test('should create, retrieve, filter, update, and delete products', async () => {
    const token = await getAuthToken();

    const createRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Smart Watch Pro',
        description: 'Fitness wearable with heart-rate tracking',
        category: 'Wearables',
      });

    expect(createRes.statusCode).toBe(201);
    const productId = createRes.body.data.product._id;

    await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Cloud CRM',
        description: 'Customer relationship management suite',
        category: 'Software',
      });

    const listRes = await request(app)
      .get('/api/products?category=Wearables')
      .set('Authorization', `Bearer ${token}`);

    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].name).toBe('Smart Watch Pro');

    const updateRes = await request(app)
      .put(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Smart Watch Ultra' });

    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.body.data.product.name).toBe('Smart Watch Ultra');

    const deleteRes = await request(app)
      .delete(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(deleteRes.statusCode).toBe(200);

    const getDeletedRes = await request(app)
      .get(`/api/products/${productId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(getDeletedRes.statusCode).toBe(404);
  });
});

