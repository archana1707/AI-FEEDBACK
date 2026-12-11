const dotenv = require('dotenv');

dotenv.config();

const parsedRedisTtl = parseInt(process.env.REDIS_TTL_SECONDS, 10);

const config = {
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  mongodbUri:
    process.env.MONGODB_URI || 'mongodb://localhost:27017/ai_feedback_analyzer',
  jwtSecret: process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  redisUrl: process.env.REDIS_URL || '',
  redisTtlSeconds:
    Number.isFinite(parsedRedisTtl) && parsedRedisTtl > 0 ? parsedRedisTtl : 300,
  llmProvider: (process.env.LLM_PROVIDER || 'gemini').toLowerCase(),
  llmApiKey: process.env.LLM_API_KEY || '',
  llmModel: process.env.LLM_MODEL || '',
  llmBaseUrl: process.env.LLM_BASE_URL || '',
};

module.exports = config;
