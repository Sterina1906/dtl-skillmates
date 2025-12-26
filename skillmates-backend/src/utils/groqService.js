// src/utils/groqService.js
const { Groq } = require('groq-sdk');
const logger = require('./logger');

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY
});

const generateTestQuestions = async (skillCategory) => {
  try {
    const prompt = `You are an expert educator creating professional certification tests for skill assessment.

Generate a complete test for: ${skillCategory}

Requirements:
1. Create exactly 15 questions
2. Mix of question types:
   - 5 Multiple Choice Questions (4 options each)
   - 5 Short Answer Questions
   - 5 Coding/Practical Questions (if applicable)
3. Difficulty distribution: 30% Easy, 40% Medium, 30% Hard
4. Each question should be clear and professional
5. Include realistic correct answers
6. Add point values (Easy=1, Medium=2, Hard=3 points)

Return ONLY valid JSON format:
{
  "questions": [
    {
      "id": 1,
      "text": "Question text here",
      "type": "MCQ|SHORT_ANSWER|CODING",
      "difficulty": "EASY|MEDIUM|HARD",
      "points": 1-3,
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "correctAnswer": "Answer or option index",
      "explanation": "Brief explanation"
    }
  ]
}

Skill Category: ${skillCategory}`;

    const completion = await groq.chat.completions.create({
      messages: [{ role: 'user', content: prompt }],
      model: 'llama3-70b-8192',
      temperature: 0.7,
      max_tokens: 4000,
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No content returned from Groq API');
    }

    // Extract JSON from the response
    const jsonMatch = content.match(/```json\n([\s\S]*?)\n```/);
    const jsonString = jsonMatch ? jsonMatch[1] : content;
    const result = JSON.parse(jsonString);

    return result.questions;
  } catch (error) {
    logger.error('Error generating test questions with Groq:', error);
    throw new Error('Failed to generate test questions');
  }
};

module.exports = {
  generateTestQuestions
};