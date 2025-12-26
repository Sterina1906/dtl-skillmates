// src/controllers/materialController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const ApiError = require('../utils/ApiError');
const { uploadFile, deleteFile } = require('../utils/fileUpload');
const logger = require('../utils/logger');

// @desc    Upload material
// @route   POST /api/materials/upload
// @access  Private
const uploadMaterial = async (req, res, next) => {
  try {
    const { title, description, skillCategory}=req.body;
    const userId = req.user.id;

    if (!req.file) {
      throw new ApiError(400, 'No file uploaded');
    }

    // Upload file to storage
    const { fileUrl, fileType, fileSize } = await uploadFile(req.file, userId);


    // Create material record
    const { data: material, error } = await supabase
      .from('materials')
      .insert([
        {
          title,
          description,
          skill_category: skillCategory,
          file_url: fileUrl,
          file_type: fileType,
          file_size: fileSize,
          uploaded_by: userId
        }
      ])
      .select(
        `
        *,
        uploaded_by_user:users!materials_uploaded_by_fkey(
          id,
          username,
          avatar_url
        )
      `
      )
      .single();

    if (error) {
      // Clean up the uploaded file if database operation fails
      await deleteFile(fileUrl);
      throw new ApiError(400, error.message);
    }

    res.status(201).json({
      success: true,
      data: material
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all materials
// @route   GET /api/materials
// @access  Public
const getMaterials = async (req, res, next) => {
  try {
    const { skillCategory, page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    let query = supabase
      .from('materials')
      .select(`
        *,
        uploaded_by_user:users!materials_uploaded_by_fkey(
          id,
          username,
          avatar_url
        )
      `, { count: 'exact' });

    if (skillCategory) {
      query = query.eq('skill_category', skillCategory);
    }

    const { data: materials, error, count } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: materials,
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

// @desc    Get material by ID
// @route   GET /api/materials/:id
// @access  Public
const getMaterialById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const { data: material, error } = await supabase
      .from('materials')
      .select(`
        *,
        uploaded_by_user:users!materials_uploaded_by_fkey(
          id,
          username,
          avatar_url,
          bio
        )
      `)
      .eq('id', id)
      .single();

    if (error || !material) {
      throw new ApiError(404, 'Material not found');
    }

    res.status(200).json({
      success: true,
      data: material
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete material
// @route   DELETE /api/materials/:id
// @access  Private (Owner or Admin)
const deleteMaterial = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    // Get material to check ownership and get file URL
    const { data: material, error: materialError } = await supabase
      .from('materials')
      .select('*')
      .eq('id', id)
      .single();

    if (materialError || !material) {
      throw new ApiError(404, 'Material not found');
    }

    // Check if user is owner or admin
    if (material.uploaded_by !== userId && req.user.role !== 'admin') {
      throw new ApiError(
        403,
        'Not authorized to delete this material'
      );
    }

    // Delete file from storage
    await deleteFile(material.file_url);

    // Delete material record
    const { error } = await supabase
      .from('materials')
      .delete()
      .eq('id', id);

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(httpStatus.NO_CONTENT).send();
  } catch (error) {
    next(error);
  }
};

module.exports = {
  uploadMaterial,
  getMaterials,
  getMaterialById,
  deleteMaterial
};