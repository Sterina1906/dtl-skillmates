// src/controllers/chatController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

// @desc    Get chat messages
// @route   GET /api/messages/:connectionId
// @access  Private
const getMessages = async (req, res, next) => {
  try {
    const { connectionId } = req.params;
    const userId = req.user.id;

    // Verify user has access to this chat
    const { data: connection, error: connectionError } = await supabase
      .from('connections')
      .select('*')
      .eq('id', connectionId)
      .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
      .single();

    if (connectionError || !connection) {
      throw new ApiError(httpStatus.FORBIDDEN, 'Not authorized to view these messages');
    }

    // Get messages
    const { data: messages, error } = await supabase
      .from('messages')
      .select('*')
      .eq('connection_id', connectionId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new ApiError(httpStatus.BAD_REQUEST, error.message);
    }

    res.status(httpStatus.OK).json({
      success: true,
      data: messages
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Send a message
// @route   POST /api/messages
// @access  Private
const sendMessage = async (req, res, next) => {
  try {
    const { connectionId, content, messageType = 'TEXT' } = req.body;
    const userId = req.user.id;

    // Verify user has access to this chat
    const { data: connection, error: connectionError } = await supabase
      .from('connections')
      .select('*')
      .eq('id', connectionId)
      .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
      .single();

    if (connectionError || !connection) {
      throw new ApiError(
        httpStatus.FORBIDDEN,
        'Not authorized to send messages in this chat'
      );
    }

    // Create message
    const { data: message, error: messageError } = await supabase
      .from('messages')
      .insert([
        {
          connection_id: connectionId,
          sender_id: userId,
          content,
          message_type: messageType,
          is_read: false
        }
      ])
      .select()
      .single();

    if (messageError || !message) {
      throw new ApiError(httpStatus.BAD_REQUEST, messageError?.message || 'Failed to create message');
    }

    // Get sender details
    const { data: sender, error: senderError } = await supabase
      .from('users')
      .select('id, username, avatar_url')
      .eq('id', userId)
      .single();

    if (senderError || !sender) {
      throw new ApiError(httpStatus.INTERNAL_SERVER_ERROR, 'Failed to fetch sender details');
    }

    // Emit message to recipient
    const recipientId =
      connection.requester_id === userId ? connection.recipient_id : connection.requester_id;

    req.io.to(recipientId).emit('new_message', {
      ...message,
      sender
    });

    // Respond with created message
    res.status(201).json({
      success: true,
      data: message
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark messages as read
// @route   PATCH /api/messages/read
// @access  Private
const markAsRead = async (req, res, next) => {
  try {
    const { messageIds } = req.body;
    const userId = req.user.id;

    // Verify user has access to these messages
    const { data: messages, error: messagesError } = await supabase
      .from('messages')
      .select('connection_id')
      .in('id', messageIds);

    if (messagesError || !messages || messages.length === 0) {
      throw new ApiError(httpStatus.NOT_FOUND, 'Messages not found');
    }

    // Get unique connection IDs
    const connectionIds = [...new Set(messages.map(m => m.connection_id))];

    // Verify user has access to these connections
    const { data: connections, error: connectionsError } = await supabase
      .from('connections')
      .select('id')
      .in('id', connectionIds)
      .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`);

    if (connectionsError || !connections || connections.length === 0) {
      throw new ApiError(httpStatus.FORBIDDEN, 'Not authorized to update these messages');
    }

    // Update messages as read
    const { error: updateError } = await supabase
      .from('messages')
      .update({ is_read: true, read_at: new Date().toISOString() })
      .in('id', messageIds)
      .eq('is_read', false);

    if (updateError) {
      throw new ApiError(httpStatus.BAD_REQUEST, updateError.message);
    }

    res.status(201).json({
      success: true,
      message: 'Messages marked as read'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMessages,
  sendMessage,
  markAsRead
};