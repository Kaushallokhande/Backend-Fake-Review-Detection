import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

const HF_TOKEN = process.env.HF_TOKEN;
if (!HF_TOKEN) {
  console.error("Missing HF_TOKEN in .env file");
  process.exit(1);
}

const headers = {
  Authorization: `Bearer ${HF_TOKEN}`,
  "Content-Type": "application/json",
};

// ---------------------------------------------------
// Generic Retry Wrapper
// ---------------------------------------------------
async function withRetry(fn, retries = 3, delay = 800) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === retries) throw error;
      console.warn(`Retry ${attempt} failed — retrying in ${delay}ms`);
      await new Promise((res) => setTimeout(res, delay));
    }
  }
}

// ---------------------------------------------------
// SENTIMENT ANALYSIS
// ---------------------------------------------------
export async function analyzeSentiment(text) {
  try {
    console.log("Here in sentiment analysis");
    const res = await axios.post("https://router.huggingface.co/hf-inference/models/distilbert/distilbert-base-uncased-finetuned-sst-2-english",
      { inputs: text },
      { headers }
    );
    const results = res.data[0];

    const topResult = results.reduce((highest, current) =>
      current.score > highest.score ? current : highest
      , results[0]);

    // console.log("Top sentiment response:", topResult.label, topResult.score);

    return { label: topResult.label, score: topResult.score };

  } catch (error) {
    console.error("Sentiment analysis error:", error.message);
    return { label: "UNKNOWN", score: 0 };
  }
}

// ---------------------------------------------------
// NAMED ENTITY RECOGNITION
// ---------------------------------------------------
export async function analyzeNER(text) {
  return withRetry(async () => {
    try {
      // console.log("\n Running NER...");
      // console.log("Input:", text);

      const res = await axios.post(
        "https://router.huggingface.co/hf-inference/models/dslim/bert-base-NER",
        { inputs: text },
        { headers }
      );

      const data = Array.isArray(res.data[0]) ? res.data[0] : res.data;
      // console.log("Raw NER data:", data);

      const entities = data
        .filter((ent) => ent.entity_group && ent.word)
        .map((ent) => ({
          entity: ent.entity_group,
          word: ent.word,
          score: Number(ent.score?.toFixed(3)),
        }));

      // console.log("Extracted Entities:", entities);

      return entities;
    }
    catch (error) {
      console.error("NER analysis error:", error.response?.data || error.message);
      return [];
    }
  });
}


// ---------------------------------------------------
// SPAM / TOXICITY DETECTION
// ---------------------------------------------------
export async function analyzeSpam(text) {
  return withRetry(async () => {
    try {
      const res = await axios.post(
        "https://router.huggingface.co/hf-inference/models/unitary/toxic-bert",
        { inputs: text },
        { headers }
      );

      const results = res.data[0];
      const topResult = results.reduce((highest, current) =>
        current.score > highest.score ? current : highest
        , results[0]);

      console.log(topResult.label, topResult.score);

      return {
        label: topResult.label,
        score: Number((topResult.score * 100).toFixed(1))
      };

    } catch (error) {
      console.error("Spam detection error:", error.message);
      return { label: "UNKNOWN", score: 0 };
    }
  });
}

// ---------------------------------------------------
// URL / LINK DETECTION (Simple Regex)
// ---------------------------------------------------
export function detectLinks(text) {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const urls = text.match(urlRegex) || [];
  return {
    count: urls.length,
    urls,
    has_link: urls.length > 0
  };
}

// ---------------------------------------------------
// KEYWORD / PROMOTIONAL DETECTION
// ---------------------------------------------------
export function detectPromotionalKeywords(text) {
  const promotionalKeywords = ["best", "amazing", "buy now", "free", "discount", "sale"];
  const found = promotionalKeywords.filter((kw) =>
    text.toLowerCase().includes(kw)
  );
  return {
    count: found.length,
    keywords: found,
    is_promotional: found.length > 0
  };
}
