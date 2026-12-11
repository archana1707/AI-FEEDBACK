const mongoose = require('mongoose');
const config = require('./env');

const connectDB = async (uri = config.mongodbUri) => {
  if (!uri) {
    throw new Error('MONGODB_URI is not defined');
  }

  mongoose.set('strictQuery', true);
  const conn = await mongoose.connect(uri);
  return conn;
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};

module.exports = { connectDB, disconnectDB };

