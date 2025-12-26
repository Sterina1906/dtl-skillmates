// src/utils/jwt.js
const { supabase } = require('../config/supabase');

// No need for JWKS or manual HS256 verification

// Get token from Authorization header
const getTokenFromHeader = (req) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return null;

  const parts = authHeader.split(' ');
  if (parts.length === 2 && parts[0] === 'Bearer') {
    return parts[1];
  }
  return null;
};

// Verify token using Supabase API
const verifyToken = async (token) => {
  try {
    if (!token || token.split('.').length !== 3) {
      console.error('Malformed token detected:', token);
      throw new Error('Token is malformed');
    }

    const { data: { user }, error } = await supabase.auth.getUser(token);

    if (error || !user) {
      throw new Error('Invalid or expired token');
    }

    return user;
  } catch (err) {
    console.error('Token verification error:', err.message);
    throw new Error('Invalid or expired token');
  }
};


module.exports = {
  getTokenFromHeader,
  verifyToken,
};
