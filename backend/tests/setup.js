const fs = require('fs');
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { setRedisClientForTest } = require('../src/config/redis');
const { resetDashboardCacheVersion } = require('../src/services/cacheService');

let mongoServer;

const resolveSystemBinary = () => {
  if (process.env.MONGOMS_SYSTEM_BINARY && fs.existsSync(process.env.MONGOMS_SYSTEM_BINARY)) {
    return process.env.MONGOMS_SYSTEM_BINARY;
  }
  const windowsDefault = 'C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe';
  if (process.platform === 'win32' && fs.existsSync(windowsDefault)) {
    return windowsDefault;
  }
  return undefined;
};

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'test_jwt_secret';
  const systemBinary = resolveSystemBinary();
  mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
}, 180000);

afterEach(async () => {
  setRedisClientForTest(null, false);
  resetDashboardCacheVersion();
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});
