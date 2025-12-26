// src/middleware/authMiddleware.js
const { verifyToken } = require('../utils/jwt');
const ApiError = require('../utils/ApiError');
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');

// Get token from Authorization header
const getTokenFromHeader = (req) => {
  const authHeader = req.headers.authorization;
  return authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
};

// Protect middleware - verifies token and attaches user profile to req.user
const protect = async (req, res, next) => {
  try {
    const token = getTokenFromHeader(req);

    if (!token) {
      throw new ApiError(httpStatus.UNAUTHORIZED, 'Not authorized, no token provided');
    }

    // Verify token with Supabase
const authUser = await verifyToken(token); // Supabase auth user

if (!authUser || !authUser.id) {
  throw new ApiError(httpStatus.UNAUTHORIZED, 'Invalid or expired token');
}

const { data: user, error } = await supabase
  .from('users')
  .select('*')
  .eq('id', authUser.id)
  .single();



    if (error || !user) {
      throw new ApiError(httpStatus.UNAUTHORIZED, 'User not found');
    }

    // Attach user to request object
    req.user = user;
    next();
  }catch (err) {
  if (err instanceof ApiError) {
    return next(err);
  }
  next(new ApiError(httpStatus.UNAUTHORIZED, 'Invalid or expired token'));
}

};

// Role-based authorization middleware
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new ApiError(
          httpStatus.FORBIDDEN,
          `User role ${req.user?.role || 'unknown'} is not authorized to access this route`
        )
      );
    }
    next();
  };
};

module.exports = {
  protect,
  authorize,
};
