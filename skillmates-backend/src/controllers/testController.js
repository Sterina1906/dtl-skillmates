// src/controllers/testController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const { generateTestQuestions } = require('../utils/testGenerator');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

// @desc    Get all available tests
// @route   GET /api/tests
// @access  Public
const getTests = async (req, res, next) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const offset = (page - 1) * limit;

    const { data: tests, error, count } = await supabase
      .from('tests')
      .select('*', { count: 'exact' })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: tests,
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

// @desc    Get test by category
// @route   GET /api/tests/:category
// @access  Public
const getTestByCategory = async (req, res, next) => {
  try {
    const { category } = req.params;

    const { data: test, error } = await supabase
      .from('tests')
      .select('*')
      .ilike('skill_category', category)
      .single();

    if (error || !test) {
      throw new ApiError(400, 'Test not found');
    }

    res.status(200).json({
      success: true,
      data: test
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Generate a new test for a category
// @route   POST /api/tests/generate/:category
// @access  Private (Admin only)
const generateTest = async (req, res, next) => {
  try {
    const { category } = req.params;
    const userId = req.user.id;

    // Check if test already exists
    const { data: existingTest } = await supabase
      .from('tests')
      .select('id')
      .ilike('skill_category', category)
      .single();

    if (existingTest) {
      throw new ApiError(
        400,
        'Test for this category already exists'
      );
    }

    // Generate test questions using Ollama 3.2:1b
    const questions = await generateTestQuestions(category);

    // Create test in database
    const { data: test, error } = await supabase
      .from('tests')
      .insert([
        {
          skill_category: category,
          test_title: `${category} Certification Test`,
          test_description: `Test your ${category} knowledge with this comprehensive assessment.`,
          questions: questions,
          passing_score: 10,
          max_score: questions.reduce((sum, q) => sum + q.points, 0),
          duration_minutes: 60,
          created_by: userId
        }
      ])
      .select()
      .single();

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(201).json({
      success: true,
      data: test
    });
  } catch (error) {
    logger.error("Generate test error:", error);
    next(error);
  }
};

// @desc    Get test by ID
// @route   GET /api/tests/:id
// @access  Public
const getTestById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const { data: test, error } = await supabase
      .from('tests')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !test) {
      throw new ApiError(400, 'Test not found');
    }

    // Don't send correct answers to the client
    const testWithoutAnswers = {
      ...test,
      questions: test.questions.map(q => {
        const { correctAnswer, ...question } = q;
        return question;
      })
    };

    res.status(200).json({
      success: true,
      data: testWithoutAnswers
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getTests,
  getTestByCategory,
  generateTest,
  getTestById
};
