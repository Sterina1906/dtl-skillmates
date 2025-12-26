// src/routes/chatRoutes.js
const express = require('express');
const { check } = require('express-validator');
const chatController = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validator');

const router = express.Router();

// All routes are protected
router.use(protect);

// @route   GET /api/messages/:connectionId
// @desc    Get chat messages
// @access  Private
router.get(
  '/:connectionId',
  [
    check('connectionId', 'Connection ID is required').not().isEmpty()
  ],
  validate,
  chatController.getMessages
);

// @route   POST /api/messages
// @desc    Send a message
// @access  Private
router.post(
  '/',
  [
    check('connectionId', 'Connection ID is required').not().isEmpty(),
    check('content', 'Message content is required').not().isEmpty(),
    check('messageType', 'Invalid message type').optional().isIn(['TEXT', 'IMAGE', 'FILE'])
  ],
  validate,
  chatController.sendMessage
);

// @route   PATCH /api/messages/read
// @desc    Mark messages as read
// @access  Private
router.patch(
  '/read',
  [
    check('messageIds', 'Message IDs are required').isArray().notEmpty()
  ],
  validate,
  chatController.markAsRead
);

module.exports = router;