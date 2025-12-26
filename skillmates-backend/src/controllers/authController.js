// src/controllers/authController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const { generateToken } = require('../utils/jwt');
const { hashPassword, comparePasswords } = require('../utils/password');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');
const { validationResult } = require('express-validator');

// In your register function
const register = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  try {
    const { email, password, username,role, full_name, bio, certified_skills } = req.body;

    // 1) Hash password for public.users table
    const passwordHash = await hashPassword(password); // uses your utils/password.js[bcrypt][web:134][web:140]

    // 2) Create user in Supabase Auth
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      password_hash: passwordHash,
      full_name,
      bio,
      role,
      certified_skills,
      options: {
        data: { username },
      },
    });

    if (error) {
      console.error('Supabase signUp error FULL:', {
        message: error.message,
        name: error.name,
        status: error.status,
        code: error.code,
      });
      return res.status(400).json({
        success: false,
        message: error.message,
        code: error.code,
      });
    }

    // 3) Insert profile row in public.users with password_hash NOT NULL
    const { data: profile, error: profileError } = await supabase
      .from('users')
      .insert([
        {
          id: data.user.id,
          email,
          username,
          password_hash: passwordHash,
          full_name,
          bio,
          role,
          certified_skills, // ✅ satisfies NOT NULL
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ])
      .select()
      .single();

    if (profileError) {
      console.error('Profile creation error DETAILS:', profileError);
      return res.status(500).json({
        success: false,
        message: 'Failed to create user profile',
      });
    }

    // 4) Do NOT sign in here (as requested)
    return res.status(201).json({
      success: true,
      data: {
        user: profile, // profile from public.users
      },
    });
  } catch (error) {
    console.error('Registration error:', error);
    const statusCode =
      error.statusCode && Number.isInteger(error.statusCode)
        ? error.statusCode
        : 500;
    return res.status(statusCode).json({
      success: false,
      message: error?.message || 'An unexpected error occurred',
    });
  }
};


const login = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  try {
    const { email, password } = req.body;

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    const { session, user } = data || {};

    console.log('Login email:', email);
    console.log('Login error raw:', error);

    if (error || !session) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
        supabaseMessage: error?.message || null,   // temporary, for debugging
      });
    }

    // ... rest unchanged

    // Get user profile from public.users table
    const { data: userProfile, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileError || !userProfile) {
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch user profile'
      });
    }

    // Remove sensitive data
    const { password: _, ...userWithoutPassword } = userProfile;

    return res.status(200).json({
      success: true,
      data: {
        user: userWithoutPassword,
        accessToken: session.access_token,
        refreshToken: session.refresh_token
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({
      success: false,
      message: 'An unexpected error occurred'
    });
  }
};

const getMe = async (req, res, next) => {
  try {
    // User is already in req.user from protect middleware
    const { password, ...userWithoutPassword } = req.user;
    res.status(200).json({
      success: true,
      data: userWithoutPassword
    });
  } catch (error) {
    next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
      return res.status(400).json({ success: false, message: 'No token provided' });
    }

    // Supabase has no direct server-side logout for access_token
    // You can revoke refresh tokens via supabase.auth.admin API if needed
    // For now, just respond success for client to delete token
    res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
};
// Refresh access token using refresh token
const refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    console.log('req.body:', req.body);

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: 'Refresh token required',
      });
    }

    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: refreshToken,
    });

    if (error || !data?.session) {
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired refresh token',
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token, // rotated
        expiresIn: data.session.expires_in,
      },
    });
  } catch (err) {
    console.error('Refresh token error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to refresh token',
    });
  }
};


const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        message: 'Email is required',
      });
    }

    // Supabase forgot password API
    const { data, error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Password reset email sent',
      data
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({
      success: false,
      message: 'Server error'
    });
  }
};

module.exports = {
  register,
  login,
  getMe,
  logout,
  refreshToken,
  forgotPassword, // ✅ Make sure this is exported
};
