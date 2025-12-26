// Update src/routes/materialRoutes.js
const express = require('express');
const multer = require('multer');
const { check } = require('express-validator');
const materialController = require('../controllers/materialController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validator');

const router = express.Router();

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain',
      'image/jpeg',
      'image/png',
      'image/gif'
    ];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only documents and images are allowed.'));
    }
  }
});

// Public routes
router.get('/', materialController.getMaterials);
router.get('/:id', materialController.getMaterialById);

// Protected routes
router.use(protect);

router.post(
  '/upload',
  upload.single('file'), // 'file' is the field name in the form data
  [
    check('title', 'Title is required').not().isEmpty(),
    check('skillCategory', 'Skill category is required').not().isEmpty()
  ],
  validate,
  materialController.uploadMaterial
);

router.delete(
  '/:id',
  [
    check('id', 'Material ID is required').not().isEmpty()
  ],
  validate,
  materialController.deleteMaterial
);

// Error handling middleware for file uploads
router.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    // A Multer error occurred when uploading
    return res.status(400).json({
      success: false,
      message: err.message || 'File upload error'
    });
  } else if (err) {
    // An unknown error occurred
    return res.status(400).json({
      success: false,
      message: err.message || 'An error occurred'
    });
  }
  next();
});

module.exports = router;