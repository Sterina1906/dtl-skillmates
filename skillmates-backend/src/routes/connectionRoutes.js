// src/routes/connectionRoutes.js
const express = require('express');
const { check } = require('express-validator');
const connectionController = require('../controllers/connectionController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validator');

const router = express.Router();

// All routes are protected
router.use(protect);

// @route   POST /api/connections/request
// @desc    Send connection request
// @access  Private
router.post(
  '/request',
  [
    check('recipientId', 'Recipient ID is required').not().isEmpty(),
    check('skillRequested', 'Skill requested is required').not().isEmpty(),
    check('skillOffered', 'Skill offered is required').not().isEmpty(),
    check('exchangeType', 'Exchange type must be MUTUAL or ONE_WAY').isIn(['MUTUAL', 'ONE_WAY'])
  ],
  validate,
  connectionController.sendConnectionRequest
);

// @route   GET /api/connections/pending
// @desc    Get pending connection requests
// @access  Private
router.get('/pending', connectionController.getPendingConnections);

// @route   GET /api/connections/active
// @desc    Get active connections
// @access  Private
router.get('/active', connectionController.getActiveConnections);

// @route   PATCH /api/connections/:id/accept
// @desc    Accept connection request
// @access  Private
router.patch(
  '/:id/accept',
  [
    check('id', 'Connection ID is required').not().isEmpty()
  ],
  validate,
  connectionController.acceptConnection
);

// @route   DELETE /api/connections/:id
// @desc    Reject or delete connection
// @access  Private
router.delete(
  '/:id',
  [
    check('id', 'Connection ID is required').not().isEmpty()
  ],
  validate,
  connectionController.deleteConnection
);

// @route   PATCH /api/connections/response
// @desc    Respond to a connection request (accept/reject)
// @access  Private
router.patch(
  '/response',
  [
    check('connectionId', 'Connection ID is required').not().isEmpty(),
    check('action', 'Action must be ACCEPT or REJECT').isIn(['ACCEPT', 'REJECT'])
  ],
  validate,
  connectionController.respondToConnectionRequest
);
// @route   GET /api/connections/suggestions
// @desc    Get connection suggestions
// @access  Private
router.get('/suggestions', connectionController.getConnectionSuggestions);

module.exports = router;
