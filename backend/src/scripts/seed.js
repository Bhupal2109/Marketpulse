import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import connectDB from '../config/db.js';
import User from '../models/User.js';
import { comparePassword, hashPassword } from '../utils/password.js';

dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)) });

const DEMO_PASSWORD = 'MarketPulseDemoOnly!2026';

const demoUsers = [
  { name: 'MarketPulse Admin', email: 'admin@marketpulse.local', role: 'admin' },
  { name: 'Sales Manager', email: 'manager@marketpulse.local', role: 'sales_manager' },
  { name: 'Sales Representative', email: 'sales@marketpulse.local', role: 'sales_representative' },
  { name: 'Marketing Manager', email: 'marketing@marketpulse.local', role: 'marketing_manager' },
];

async function ensureDemoUser(account) {
  let user = await User.findOne({ email: account.email }).select('+password');

  if (!user) {
    user = new User({
      ...account,
      password: await hashPassword(DEMO_PASSWORD),
    });
  } else {
    if (user.name !== account.name) user.name = account.name;
    if (user.role !== account.role) user.role = account.role;

    let passwordMatches = false;
    try {
      passwordMatches = await comparePassword(DEMO_PASSWORD, user.password);
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
    }

    if (!passwordMatches) {
      user.password = await hashPassword(DEMO_PASSWORD);
    }
  }

  if (user.isNew || user.isModified()) {
    await user.save();
  }
}

async function seedDemoUsers() {
  for (const account of demoUsers) {
    await ensureDemoUser(account);
  }
}

async function main() {
  try {
    await connectDB();
    await seedDemoUsers();
    console.log('Demo user seed completed successfully (4 accounts).');
  } catch (error) {
    process.exitCode = 1;
    console.error('Demo user seeding failed. Check the database connection and seed configuration.');
  } finally {
    try {
      await mongoose.disconnect();
      console.log('MongoDB connection closed.');
    } catch (error) {
      process.exitCode = 1;
      console.error('MongoDB connection cleanup failed.');
    }
  }
}

main();
