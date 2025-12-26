const fetch = require("node-fetch");
const logger = require("./logger");

const OLLAMA_URL = "http://localhost:11434/api/generate";
const MODEL = "llama3.2:1b"; // Your small model

function safeJSONParse(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    // Try to fix common issues: trailing commas, smart quotes
    const fixed = text
      .replace(/,\s*]/g, "]")       // trailing comma before array end
      .replace(/,\s*}/g, "}")       // trailing comma before object end
      .replace(/“|”/g, '"');        // smart quotes
    return JSON.parse(fixed);
  }
}

const generateTestQuestions = async (skillCategory) => {
  if (!skillCategory) throw new Error("Skill category is required");

  const prompt = `
Generate exactly 15 professional test questions for the skill category: "${skillCategory}"

Rules:
- 5 MCQ, 5 Short Answer, 5 Coding
- Difficulty distribution: 30% Easy, 40% Medium, 30% Hard
- Points: Easy=1, Medium=2, Hard=3
- For MCQs, include 4-5 options and specify the correct answer using the full option text
- Include an explanation for each question

Return ONLY valid JSON in the following format:

{
  "questions": [
    {
      "id": 1,
      "text": "Question text",
      "type": "MCQ|SHORT_ANSWER|CODING",
      "difficulty": "EASY|MEDIUM|HARD",
      "points": 1,
      "options": ["Option 1 text", "Option 2 text", "Option 3 text", "Option 4 text"],
      "correctOptionIndex": 1,
      "explanation": "Explanation text"
    }
  ]
}
`;

  try {
    const response = await fetch(OLLAMA_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        stream: false,
        options: { temperature: 0 } // deterministic output
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    if (!data.response) throw new Error("Empty response from Ollama");

    const parsed = safeJSONParse(data.response);

    if (!parsed.questions || parsed.questions.length !== 15) {
      throw new Error("Invalid question format returned");
    }

    // Validate each question
    parsed.questions.forEach((q, i) => {
      if (
  q.type === "MCQ" &&
  (typeof q.correctOptionIndex !== "number" ||
   q.correctOptionIndex < 0 ||
   q.correctOptionIndex >= q.options.length)
) {
  throw new Error(`Question ${i + 1} has invalid correctOptionIndex`);
}
    });

    return parsed.questions;

  } catch (error) {
    logger.error("Ollama test generation error:", error);
    throw error;
  }
};

module.exports = { generateTestQuestions };
