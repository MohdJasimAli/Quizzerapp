require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');
const bootstrapAdmin = require('./config/bootstrapAdmin');

const PORT = process.env.PORT || 5000;

// Connect to MongoDB, ensure primary admin exists, and start server
connectDB().then(async () => {
  await bootstrapAdmin();
  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`  KAIROS TEST BACKEND SERVER RUNNING ON PORT ${PORT}`);
    console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`  Health Check: http://localhost:${PORT}/api/health`);
    console.log(`====================================================`);
  });
});
