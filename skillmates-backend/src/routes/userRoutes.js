// src/routes/userRoutes.js
const express = require('express');
const { check } = require('express-validator');
const userController = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validator');

const router = express.Router();

// @route   GET /api/users/profile/:id
// @desc    Get user profile by ID
// @access  Public
router.get('/profile/:id', userController.getUserProfile);

// @route   PATCH /api/users/profile
// @desc    Update user profile
// @access  Private
router.patch(
  '/profile',
  [
    protect,
    check('username', 'Username is required').optional().not().isEmpty(),
    check('bio', 'Bio must be a string').optional().isString(),
    check('avatar_url', 'Avatar URL must be a valid URL').optional().isURL()
  ],
  validate,
  userController.updateProfile
);

// @route   GET /api/users/search
// @desc    Search users by username or skill
// @access  Private
router.get(
  '/search',
  protect,
  [
    check('q', 'Search query must be a string').optional().isString(),
    check('skill', 'Skill must be a string').optional().isString(),
    check('page', 'Page must be a number').optional().isInt({ min: 1 }),
    check('limit', 'Limit must be a number').optional().isInt({ min: 1, max: 100 })
  ],
  validate,
  userController.searchUsers
);

module.exports = router;