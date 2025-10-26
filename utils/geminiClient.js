import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
dotenv.config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

async function withRetry(fn, retries = 3, delay = 800) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === retries) throw err;
      console.warn(`Gemini retry ${attempt} failed — retrying in ${delay}ms`);
      await new Promise(res => setTimeout(res, delay));
    }
  }
}

export async function detectAIContent(username, feedback) {
  const prompt = `
Analyze the following review and username.
Return ONLY a JSON (no markdown, no code fences) with keys:
"ai_probability" (0 to 1), and "label" ("Human", "AI-like", "Suspicious").

Username: ${username}
Feedback: ${feedback}

Consider username randomness (e.g., gibberish → higher AI/suspicious score)
and writing patterns (repetition, generic tone, overuse of perfect grammar → AI-like).
`;

  const response = await withRetry(async () => {
    return await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt
    });
  });

  // Extract reply text safely
  const reply =
    response?.response?.candidates?.[0]?.content?.parts?.[0]?.text ||
    response?.text ||
    "{}";

  // Clean markdown/code fences if any
  const clean = reply.replace(/```json|```/g, "").trim();

  try {
    const parsed = JSON.parse(clean);
    console.log("Gemini JSON:", parsed);

    return {
      ai_probability: parsed.ai_probability ?? 0.5,
      label: parsed.label ?? "Unknown"
    };
  } catch (err) {
    console.error("JSON Parse Failed:", err.message);
    console.log("Gemini Output (unparsed):", clean);
    return { ai_probability: 0.5, label: "Unknown" };
  }
}
