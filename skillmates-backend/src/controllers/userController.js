// src/controllers/userController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const ApiError = require('../utils/ApiError');

// @desc    Get user profile
// @route   GET /api/users/profile/:id
// @access  Public
const getUserProfile = async (req, res, next) => {
  try {
    const { id } = req.params;

    const { data: user, error } = await supabase
      .from('users')
      .select(`
        id,
        username,
        email,
        avatar_url,
        bio,
        is_certified_tutor,
        certified_skills,
        user_role,
        created_at
      `)
      .eq('id', id)
      .single();

    if (error && error.code !== 'PGRST116') {
  throw new ApiError(400, error.message);
}


    res.status(200).json({
      success: true,
      data: user
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user profile
// @route   PATCH /api/users/profile
// @access  Private
const updateProfile = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { username, bio, avatar_url, certified_skills} = req.body;

    // Check if username is being updated and if it's already taken
    if (username) {
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('username', username)
        .not('id', 'eq', userId)
        .single();

      if (existingUser) {
        throw new ApiError(httpStatus.BAD_REQUEST, 'Username already in use');
      }
    }

    const { data: updatedUser, error } = await supabase
      .from('users')
      .update({
        username,
        bio,
        certified_skills,
        avatar_url,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select(`
        id,
        username,
        email,
        avatar_url,
        bio,
        is_certified_tutor,
        certified_skills,
        user_role,
        created_at
      `)
      .single();

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: updatedUser
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Search users
// @route   GET /api/users/search
// @access  Private
const searchUsers = async (req, res, next) => {
  try {
    const { q, skill, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('users')
      .select(`
        id,
        username,
        email,
        avatar_url,
        bio,
        is_certified_tutor,
        certified_skills,
        user_role
      `, { count: 'exact' });

    if (q) {
      query = query.ilike('username', `%${q}%`);
    }

    if (skill) {
      query = query.contains('certified_skills', [skill]);
    }

    const { data: users, error, count } = await query
      .range(offset, offset + limit - 1);

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: users,
      pagination: {
        total: count,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(count / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getUserProfile,
  updateProfile,
  searchUsers
};