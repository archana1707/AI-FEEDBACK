const mongoose = require('mongoose');
const { isRedisReady } = require('../config/redis');
const { isAiConfigured } = require('../services/aiService');
const config = require('../config/env');

const getHealth = (_req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  const redisConnected = isRedisReady();
  const aiConfigured = isAiConfigured();

  return res.status(200).json({
    success: true,
    message: 'API is healthy',
    data: {
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      services: {
        database: dbConnected ? 'connected' : 'disconnected',
        redis: redisConnected ? 'connected' : 'unavailable',
        ai: {
          configured: aiConfigured,
          provider: config.llmProvider,
        },
      },
    },
  });
};

module.exports = { getHealth };

