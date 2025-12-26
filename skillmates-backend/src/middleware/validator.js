const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');
const httpStatus = require('http-status');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) {
    return next();
  }
  
  const extractedErrors = errors.array().map(err => ({
    field: err.param,
    message: err.msg
  }));

  // Log the validation errors for debugging
  console.error('Validation errors:', extractedErrors);

  const error = new ApiError(400, 'Validation failed');
  error.errors = extractedErrors;
  
  // Pass to error handling middleware
  next(error);
};

module.exports = validate;