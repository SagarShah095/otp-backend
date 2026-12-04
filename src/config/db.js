const dns = require('dns');
const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    throw new Error('MONGO_URI environment variable is missing');
  }

  const dbName = process.env.DB_NAME || 'register_system';

  try {
    const conn = await mongoose.connect(uri, { dbName });
    console.log(`MongoDB Connected: ${conn.connection.host} (DB: ${conn.connection.name})`);
    return conn;
  } catch (error) {
    // Windows/local DNS resolvers sometimes fail SRV lookups for mongodb+srv://
    if (error.syscall === 'querySrv' && uri.startsWith('mongodb+srv://')) {
      console.warn('Default DNS SRV lookup failed, retrying with public DNS (8.8.8.8, 1.1.1.1)...');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      const conn = await mongoose.connect(uri, { dbName });
      console.log(`MongoDB Connected: ${conn.connection.host} (DB: ${conn.connection.name})`);
      return conn;
    }
    throw error;
  }
};

module.exports = connectDB;
