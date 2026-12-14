const User = require('../models/User');

/**
 * Ensures the primary administrator account exists on startup.
 * Configured via ADMIN_EMAIL / ADMIN_PASSWORD environment variables,
 * with defaults for initial platform provisioning.
 */
const bootstrapAdmin = async () => {
  try {
    const adminEmail = (process.env.ADMIN_EMAIL || 'testadmin@edu.in').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || 'TEST@5712gmail.com';

    let admin = await User.findOne({ email: adminEmail }).select('+password');

    if (!admin) {
      admin = await User.create({
        name: 'Kairos Club Administrator',
        email: adminEmail,
        password: adminPassword,
        role: 'admin',
        department: 'Administration',
        batch: 'Faculty Advisor',
        isActive: true,
      });
      console.log(`[Bootstrap] Created primary admin account: ${adminEmail}`);
    } else if (admin.role !== 'admin' || !admin.isActive) {
      admin.role = 'admin';
      admin.isActive = true;
      await admin.save();
    }
  } catch (err) {
    console.error('[Bootstrap] Admin bootstrap error:', err.message);
  }
};

module.exports = bootstrapAdmin;
