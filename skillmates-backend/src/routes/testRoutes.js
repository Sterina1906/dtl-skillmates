// src/routes/testRoutes.js
const express = require('express');
const { check } = require('express-validator');
const testController = require('../controllers/testController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validate = require('../middleware/validator');

const router = express.Router();

// Public routes
router.get('/', testController.getTests);
router.get('/:id', testController.getTestById);
router.get('/category/:category', testController.getTestByCategory);

// Protected routes (admin only)
router.post(
  '/generate/:category',
  [
    protect,
    authorize('admin'),
    check('category', 'Category is required').not().isEmpty()
  ],
  validate,
  testController.generateTest
);

module.exports = router;