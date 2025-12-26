// src/controllers/connectionController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

// @desc    Send connection request
// @route   POST /api/connections/request
// @access  Private
const sendConnectionRequest = async (req, res, next) => {
  try {
    const { recipientId, skillRequested, skillOffered, exchangeType } = req.body;
    const requesterId = req.user.id;

    // Validate exchange type
    if (!['MUTUAL', 'ONE_WAY'].includes(exchangeType)) {
      throw new ApiError(400, 'Invalid exchange type');
    }

    // Check if recipient exists
    const { data: recipient, error: recipientError } = await supabase
      .from('users')
      .select('id, certified_skills')
      .eq('id', recipientId)
      .single();

    if (recipientError || !recipient) {
      throw new ApiError(404, 'Recipient not found');
    }

    // Check if recipient has the requested skill
    if (exchangeType === 'MUTUAL' && !recipient.certified_skills?.includes(skillRequested)) {
      throw new ApiError(
        400,
        'Recipient is not certified in the requested skill'
      );
    }

    // Check if connection already exists
    const { data: existingConnection } = await supabase
      .from('connections')
      .select('*')
      .or(
        `and(requester_id.eq.${requesterId},recipient_id.eq.${recipientId},skill_requested.eq.${skillRequested})`,
        `and(requester_id.eq.${recipientId},recipient_id.eq.${requesterId},skill_requested.eq.${skillRequested})`
      )
      .in('status', ['PENDING', 'ACCEPTED']);

    if (existingConnection && existingConnection.length > 0) {
      throw new ApiError(
        400,
        'Connection request already exists'
      );
    }

    // Create connection request
    const { data: connection, error } = await supabase
      .from('connections')
      .insert([
        {
          requester_id: requesterId,
          recipient_id: recipientId,
          skill_requested: skillRequested,
          skill_offered: skillOffered,
          exchange_type: exchangeType,
          status: 'PENDING'
        }
      ])
      .select()
      .single();

    if (error) {
      throw new ApiError(400, error.message);
    }

    // Emit notification to recipient via WebSocket
    req.io.to(recipientId).emit('new_connection_request', {
      connectionId: connection.id,
      requester: {
        id: req.user.id,
        username: req.user.username,
        avatar_url: req.user.avatar_url
      },
      skillRequested,
      skillOffered,
      exchangeType
    });

    res.status(201).json({
      success: true,
      data: connection
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get pending connection requests
// @route   GET /api/connections/pending
// @access  Private
const getPendingConnections = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const { data: connections, error } = await supabase
      .from('connections')
      .select(`
        *,
        requester:users!connections_requester_id_fkey(
          id,
          username,
          email,
          avatar_url,
          bio,
          certified_skills
        )
      `)
      .eq('recipient_id', userId)
      .eq('status', 'PENDING')
      .order('created_at', { ascending: false });

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: connections
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get active connections
// @route   GET /api/connections/active
// @access  Private
const getActiveConnections = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const { data: connections, error } = await supabase
      .from('connections')
      .select(`
        *,
        requester:users!connections_requester_id_fkey(
          id,
          username,
          avatar_url,
          certified_skills
        ),
        recipient:users!connections_recipient_id_fkey(
          id,
          username,
          avatar_url,
          certified_skills
        )
      `)
      .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
      .eq('status', 'ACCEPTED')
      .order('updated_at', { ascending: false });

    if (error) {
      throw new ApiError(400, error.message);
    }

    // Format the response to show the other user's details
    const formattedConnections = connections.map(conn => {
      const otherUser = conn.requester_id === userId ? conn.recipient : conn.requester;
      const role = conn.requester_id === userId ? 'tutor' : 'learner';
      const skill = conn.requester_id === userId ? conn.skill_requested : conn.skill_offered;

      return {
        id: conn.id,
        status: conn.status,
        exchangeType: conn.exchange_type,
        skill,
        role,
        otherUser,
        createdAt: conn.created_at,
        updatedAt: conn.updated_at
      };
    });

    res.status(200).json({
      success: true,
      data: formattedConnections
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Accept connection request
// @route   PATCH /api/connections/:id/accept
// @access  Private
const acceptConnection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Get the connection
    const { data: connection, error: connectionError } = await supabase
      .from('connections')
      .select('*')
      .eq('id', id)
      .single();

    if (connectionError || !connection) {
      throw new ApiError(404, 'Connection not found');
    }

    // Verify ownership
    if (connection.recipient_id !== userId) {
      throw new ApiError(403, 'Not authorized to accept this request');
    }

    // Update connection status
    const { data: updatedConnection, error } = await supabase
      .from('connections')
      .update({
        status: 'ACCEPTED',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw new ApiError(400, error.message);
    }

    // Emit notification to requester
    req.io.to(connection.requester_id).emit('connection_accepted', {
      connectionId: updatedConnection.id,
      recipient: {
        id: req.user.id,
        username: req.user.username,
        avatar_url: req.user.avatar_url
      }
    });

    res.status(200).json({
      success: true,
      data: updatedConnection
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Reject or delete connection
// @route   DELETE /api/connections/:id
// @access  Private
const deleteConnection = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Get the connection
    const { data: connection, error: connectionError } = await supabase
      .from('connections')
      .select('*')
      .eq('id', id)
      .single();

    if (connectionError || !connection) {
      throw new ApiError(404, 'Connection not found');
    }

    // Verify ownership
    if (connection.requester_id !== userId && connection.recipient_id !== userId) {
      throw new ApiError(403, 'Not authorized to delete this connection');
    }

    // Delete the connection
    const { error } = await supabase
      .from('connections')
      .delete()
      .eq('id', id);

    if (error) {
      throw new ApiError(400, error.message);
    }

    // Notify the other user
    const otherUserId = connection.requester_id === userId 
      ? connection.recipient_id 
      : connection.requester_id;

    req.io.to(otherUserId).emit('connection_deleted', {
      connectionId: id
    });

    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

// @desc    Respond to a connection request (accept/reject)
// @route   PATCH /api/connections/response
// @access  Private
const respondToConnectionRequest = async (req, res, next) => {
  try {
    const { connectionId, action } = req.body; // action = 'ACCEPT' or 'REJECT'
    const userId = req.user.id;

    if (!connectionId || !['ACCEPT', 'REJECT'].includes(action)) {
      throw new ApiError(400, 'Connection ID and valid action are required');
    }

    // Get the connection
    const { data: connection, error: connError } = await supabase
      .from('connections')
      .select('*')
      .eq('id', connectionId)
      .single();

    if (connError || !connection) {
      throw new ApiError(404, 'Connection not found');
    }

    // Verify ownership
    if (connection.recipient_id !== userId) {
      throw new ApiError(403, 'Not authorized to respond to this request');
    }

    let status;
    if (action === 'ACCEPT') status = 'ACCEPTED';
    else status = 'REJECTED';

    const { data: updatedConnection, error: updateError } = await supabase
      .from('connections')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', connectionId)
      .select()
      .single();

    if (updateError) {
      throw new ApiError(400, updateError.message);
    }

    // Notify requester
    req.io.to(connection.requester_id).emit('connection_response', {
      connectionId,
      status,
    });

    res.status(200).json({
      success: true,
      data: updatedConnection,
    });
  } catch (err) {
    next(err);
  }
};
// src/controllers/connectionController.js
const getConnectionSuggestions = async (req, res, next) => {
  try {
    const userId = req.user.id;

    // Example: fetch users not already connected
    const { data: suggestions, error } = await supabase
      .from('users')
      .select('id, username, avatar_url, certified_skills')
      .not('id', 'eq', userId)
      .limit(10);

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: suggestions
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  sendConnectionRequest,
  getPendingConnections,
  getActiveConnections,
  acceptConnection,
  deleteConnection,
  respondToConnectionRequest,
  getConnectionSuggestions // <-- export it
};
