require('dotenv').config();
const mongoose = require('mongoose');
const bootstrapAdmin = require('../config/bootstrapAdmin');

const seedAdmin = async () => {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/kairos_test_platform';
    await mongoose.connect(mongoUri);
    console.log(`Connected to MongoDB: ${mongoUri}`);

    await bootstrapAdmin();
    console.log('Admin account verification complete.');
    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
};

seedAdmin();
