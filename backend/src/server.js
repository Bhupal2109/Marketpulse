import dotenv from 'dotenv';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import app from './app.js';
import connectDB from './config/db.js';
import { attachSocketIO } from './config/socket.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

const port = process.env.PORT || 3000;
const httpServer = createServer(app);
const io = attachSocketIO(httpServer);

let isShuttingDown = false;

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.info(`${signal} received; closing the backend server.`);

  io.close(async () => {
    try {
      await mongoose.disconnect();
      console.info('Backend server and MongoDB connection closed.');
    } catch {
      console.error('Backend shutdown could not close the MongoDB connection cleanly.');
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));

async function startServer() {
  try {
    await connectDB();

    await new Promise((resolve, reject) => {
      const onError = (error) => {
        httpServer.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        httpServer.off('error', onError);
        resolve();
      };

      httpServer.once('error', onError);
      httpServer.once('listening', onListening);
      httpServer.listen(port);
    });

    console.log(`MarketPulse backend is running on port ${port}`);
  } catch (error) {
    console.error(`Backend startup aborted: ${error.message}`);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

startServer();
