// src/routes/certificationRoutes.js
const express = require('express');
const { check } = require('express-validator');
const certificationController = require('../controllers/certificationController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validator');

const router = express.Router();

// Protected routes
router.post(
  '/start/:testId',
  [
    protect,
    check('testId', 'Test ID is required').not().isEmpty()
  ],
  validate,
  certificationController.startTestAttempt
);

router.post(
  '/submit/:attemptId',
  [
    protect,
    check('attemptId', 'Attempt ID is required').not().isEmpty(),
    check('answers', 'Answers are required').isObject()
  ],
  validate,
  certificationController.submitTestAttempt
);

router.get(
  '/my-certifications',
  protect,
  certificationController.getMyCertifications
);

module.exports = router;