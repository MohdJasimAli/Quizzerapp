require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const bootstrapAdmin = require('./config/bootstrapAdmin');
const bootstrapDemoTest = require('./config/bootstrapDemoTest');

const PORT = process.env.PORT || 5000;

// Connect to MongoDB, ensure primary admin & unlimited-attempt demo test exist, and start server
connectDB().then(async () => {
  await bootstrapAdmin();
  await bootstrapDemoTest();
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`  KAIROS TEST BACKEND SERVER RUNNING ON PORT ${PORT}`);
    console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`  Health Check: http://localhost:${PORT}/api/health`);
    console.log(`====================================================`);
  });
});
