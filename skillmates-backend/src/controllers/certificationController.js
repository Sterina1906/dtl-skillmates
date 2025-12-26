// src/controllers/certificationController.js
const httpStatus = require('http-status');
const { supabase } = require('../config/supabase');
const ApiError = require('../utils/ApiError');
const logger = require('../utils/logger');

// @desc    Start a test attempt
// @route   POST /api/certifications/start/:testId
// @access  Private
const startTestAttempt = async (req, res, next) => {
  try {
    const { testId } = req.params;
    const userId = req.user.id;

    // Check if test exists
    const { data: test, error: testError } = await supabase
      .from('tests')
      .select('*')
      .eq('id', testId)
      .single();

    if (testError || !test) {
      throw new ApiError(404, 'Test not found');
    }

    // Check if user already has an active attempt
    const { data: activeAttempt } = await supabase
      .from('test_attempts')
      .select('*')
      .eq('user_id', userId)
      .eq('test_id', testId)
      .is('submitted_at', null)
      .single();

    if (activeAttempt) {
      return res.status(200).json({
        success: true,
        data: {
          attemptId: activeAttempt.id,
          message: 'Resuming existing test attempt'
        }
      });
    }

    // Create a new test attempt
    const { data: attempt, error } = await supabase
      .from('test_attempts')
      .insert([
        {
          user_id: userId,
          test_id: testId,
          started_at: new Date().toISOString(),
          time_limit_minutes: test.duration_minutes
        }
      ])
      .select()
      .single();

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(201).json({
      success: true,
      data: {
        attemptId: attempt.id,
        message: 'Test attempt started'
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Submit test attempt
// @route   POST /api/certifications/submit/:attemptId
// @access  Private
const submitTestAttempt = async (req, res, next) => {
  try {
    const { attemptId } = req.params;
    const { answers } = req.body;
    const userId = req.user.id;

    // Get the test attempt
    const { data: attempt, error: attemptError } = await supabase
      .from('test_attempts')
      .select('*, tests(*)')
      .eq('id', attemptId)
      .single();

    if (attemptError || !attempt) {
      throw new ApiError(404, 'Test attempt not found');
    }

    // Verify ownership
    if (attempt.user_id !== userId) {
      throw new ApiError(403, 'Not authorized to submit this attempt');
    }

    // Check if already submitted
    if (attempt.submitted_at) {
      throw new ApiError(400, 'Test already submitted');
    }

    // Get test questions
    const test = attempt.tests;
    const questions = test.questions;

    // Calculate score
    let score = 0;
    const results = questions.map(question => {
  const userAnswer = answers[question.id];
  let isCorrect = false;

  if (question.type === 'MCQ') {
    // userAnswer is option number (1-based from frontend)
    const selectedIndex = Number(userAnswer) - 1;

    isCorrect = selectedIndex === question.correctOptionIndex;
  } 
  else {
    // SHORT_ANSWER / CODING (basic comparison)
    isCorrect =
      String(userAnswer).trim().toLowerCase() ===
      String(question.correctAnswer).trim().toLowerCase();
  }

  if (isCorrect) score += question.points;

  return {
    questionId: question.id,
    questionText: question.text,
    correctAnswer:
      question.type === 'MCQ'
        ? question.options[question.correctOptionIndex]
        : question.correctAnswer,
    userAnswer,
    isCorrect,
    points: question.points,
    pointsEarned: isCorrect ? question.points : 0,
    explanation: question.explanation
  };
});


    const passed = score >= test.passing_score;
    const submittedAt = new Date().toISOString();

    // Update test attempt with results
    const { data: updatedAttempt, error: updateError } = await supabase
      .from('test_attempts')
      .update({
        answers,
        results,
        score,
        passed,
        submitted_at: submittedAt,
        time_taken_minutes: Math.ceil(
          (new Date(submittedAt) - new Date(attempt.started_at)) / (1000 * 60)
        )
      })
      .eq('id', attemptId)
      .select()
      .single();

    if (updateError) {
      throw new ApiError(400, updateError.message);
    }

    // Create certification if passed
    if (passed) {
      await supabase
        .from('certifications')
        .insert([
          {
            user_id: userId,
            skill_category: test.skill_category,
            test_id: test.id,
            score,
            passed: true,
            certified_date: submittedAt,
            expiry_date: new Date(
              new Date().setFullYear(new Date().getFullYear() + 1)
            ).toISOString()
          }
        ]);

      // Update user's certified skills
      const { data: user } = await supabase
        .from('users')
        .select('certified_skills')
        .eq('id', userId)
        .single();

      const certifiedSkills = user.certified_skills || [];
      if (!certifiedSkills.includes(test.skill_category)) {
        await supabase
          .from('users')
          .update({
            certified_skills: [...certifiedSkills, test.skill_category],
            is_certified_tutor: true,
            updated_at: new Date().toISOString()
          })
          .eq('id', userId);
      }
    }

    res.status(200).json({
      success: true,
      data: {
        attempt: updatedAttempt,
        passed,
        score,
        passingScore: test.passing_score
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user's certifications
// @route   GET /api/certifications/my-certifications
// @access  Private
const getMyCertifications = async (req, res, next) => {
  try {
    const userId = req.user.id;

    const { data: certifications, error } = await supabase
      .from('certifications')
      .select(`
        *,
        tests (
          test_title,
          test_description,
          skill_category
        )
      `)
      .eq('user_id', userId)
      .order('certified_date', { ascending: false });

    if (error) {
      throw new ApiError(400, error.message);
    }

    res.status(200).json({
      success: true,
      data: certifications
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  startTestAttempt,
  submitTestAttempt,
  getMyCertifications
};