const httpStatus = require('http-status');
const logger = require('../utils/logger');

const errorHandler = (err, req, res, next) => {
  let { statusCode = 500, message } = err;
  
  // Handle validation errors from express-validator
  if (err.errors && Array.isArray(err.errors)) {
    statusCode = 400; // Bad Request
    message = 'Validation failed';
    return res.status(statusCode).json({
      success: false,
      status: statusCode,
      message,
      errors: err.errors
    });
  }

  // If status code is 500, log the error but don't expose internal errors to the client
  if (statusCode === 500) {
    logger.error('Internal server error:', {
      error: err,
      stack: err.stack,
      path: req.path,
      method: req.method,
      user: req.user ? req.user.id : 'unauthenticated'
    });
    message = 'Internal Server Error';
  } else {
    logger.warn('Client error:', {
      statusCode,
      message: err.message,
      path: req.path,
      method: req.method,
      user: req.user ? req.user.id : 'unauthenticated'
    });
  }

  // Send error response
  res.status(statusCode).json({
    success: false,
    status: statusCode,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
};

module.exports = errorHandler;