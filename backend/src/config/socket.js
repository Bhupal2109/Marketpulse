import { Server } from 'socket.io';
import { initializeNotificationSockets } from '../services/notificationSocketService.js';

const localDevelopmentOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];

function getSocketOrigins() {
  if (process.env.SOCKET_CORS_ORIGINS) {
    return process.env.SOCKET_CORS_ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean);
  }

  return process.env.NODE_ENV === 'production' ? [] : localDevelopmentOrigins;
}

export function attachSocketIO(httpServer) {
  const allowedOrigins = getSocketOrigins();
  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
    },
    allowRequest(request, callback) {
      const origin = request.headers.origin;
      callback(null, !origin || allowedOrigins.includes(origin));
    },
  });

  initializeNotificationSockets(io);
  return io;
}
