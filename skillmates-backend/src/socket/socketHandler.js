// src/socket/socketHandler.js
const { Server } = require('socket.io');
const { supabase } = require('../config/supabase');
const logger = require('../utils/logger');

const initializeSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || 'http://localhost:3000',
      methods: ['GET', 'POST']
    }
  });

  // Store user socket connections
  const userSockets = new Map();

  io.on('connection', (socket) => {
    logger.info(`New socket connection: ${socket.id}`);

    // Handle user authentication
    socket.on('authenticate', async (token) => {
      try {
        // Verify token and get user
        const { data: { user }, error } = await supabase.auth.getUser(token);
        
        if (error || !user) {
          throw new Error('Authentication failed');
        }

        // Store socket with user ID
        userSockets.set(user.id, socket.id);
        socket.userId = user.id;

        // Join user's room for private messages
        socket.join(user.id);

        logger.info(`User ${user.id} connected to socket`);
      } catch (error) {
        logger.error('Socket authentication error:', error);
        socket.emit('error', { message: 'Authentication failed' });
        socket.disconnect();
      }
    });

    // Handle joining a chat room
    socket.on('join_chat', (connectionId) => {
      if (socket.userId) {
        socket.join(`chat_${connectionId}`);
        logger.info(`User ${socket.userId} joined chat ${connectionId}`);
      }
    });

    // Handle leaving a chat room
    socket.on('leave_chat', (connectionId) => {
      socket.leave(`chat_${connectionId}`);
      logger.info(`User ${socket.userId} left chat ${connectionId}`);
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      if (socket.userId) {
        userSockets.delete(socket.userId);
        logger.info(`User ${socket.userId} disconnected from socket`);
      }
    });
  });

  // Add io to app locals for access in controllers
  return io;
};

module.exports = {
  initializeSocket
};