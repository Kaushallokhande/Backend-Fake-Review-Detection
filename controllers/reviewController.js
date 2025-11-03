import {
  analyzeSentiment,
  analyzeNER,
  analyzeSpam,
  detectLinks,
  detectPromotionalKeywords
} from "../utils/huggingfaceClient.js";
import { detectAIContent } from "../utils/geminiClient.js";
import Batch from "../models/Batch.js";
import ReviewLog from "../models/ReviewLog.js";

// ----------------------------
// Helper Functions
// ----------------------------
function mergeSubwordTokens(namedEntities) {
  if (!namedEntities || namedEntities.length === 0) return [];
  const merged = [];
  let buffer = null;

  namedEntities.forEach(e => {
    if (e.word.startsWith("##") && buffer) {
      buffer.word += e.word.slice(2);
    } else {
      if (buffer) merged.push(buffer);
      buffer = { ...e };
    }
  });
  if (buffer) merged.push(buffer);
  return merged;
}

function computeAuthenticity(sentimentScore, aiProbability, namedEntities, spamScore = 0, linkPenalty = 0, promoPenalty = 0, ratingPenalty = 0) {
  let nerPenalty = 0;
  const suspiciousEntities = namedEntities.filter(e => ["ORG", "MISC", "URL"].includes(e.entity));
  if (suspiciousEntities.length > 0) {
    nerPenalty = Math.min(suspiciousEntities.length * 0.03, 0.12);
  }

  // AI probability penalty only if high
  const aiPenalty = aiProbability > 0.7 ? (aiProbability - 0.7) * 0.4 : 0;

  let score = (sentimentScore * 0.6) + ((1 - aiProbability) * 0.4) - nerPenalty - spamScore - linkPenalty - promoPenalty - ratingPenalty - aiPenalty;
  return parseFloat(Math.max(0, Math.min(score, 1)).toFixed(3));
}

function classifyFeedbackByNER(namedEntities) {
  if (!namedEntities || namedEntities.length === 0) return "neutral";
  const counts = { promotional: 0, informational: 0 };
  namedEntities.forEach(e => {
    if (["ORG", "MISC", "URL"].includes(e.entity)) counts.promotional++;
    else if (["LOC", "PERSON", "PRODUCT"].includes(e.entity)) counts.informational++;
  });
  if (counts.promotional > counts.informational) return "promotional";
  if (counts.informational > 0) return "informational";
  return "neutral";
}

function getFinalStatus(authenticityScore) {
  if (authenticityScore >= 0.75) return "highly_authentic";
  if (authenticityScore >= 0.55) return "moderately_authentic";
  return "suspicious";
}

function ratingSentimentPenalty(rating, sentimentLabel) {
  if (!sentimentLabel || rating == null) return 0;
  if ((rating >= 4 && sentimentLabel === "NEGATIVE") || (rating <= 2 && sentimentLabel === "POSITIVE")) return 0.1;
  return 0;
}

// ----------------------------
// Main Controller
// ----------------------------
export const analyzeReviews = async (req, res) => {
  try {
    const { batch_name, reviews } = req.body;

    if (!batch_name || !reviews || !Array.isArray(reviews)) {
      return res.status(400).json({ status: "error", message: "Invalid input format" });
    }

    console.log(`Received batch "${batch_name}" with ${reviews.length} reviews...`);

    // Step 1: Create Batch Entry
    const batch = await Batch.create({
      batch_name,
      total_reviews: reviews.length,
      status: "Processing",
    });

    const startTime = Date.now();

    // Step 2: Process each review
    const results = await Promise.allSettled(
      reviews.map(async (r) => {
        const { username, feedback, rating } = r;
        const modelStart = Date.now();

        const [sentimentRes, nerRes, aiRes, spamRes] = await Promise.allSettled([
          analyzeSentiment(feedback),
          analyzeNER(feedback),
          detectAIContent(username, feedback),
          analyzeSpam(feedback)
        ]);

        const sentimentData = sentimentRes.value || {};
        const nerData = nerRes.value || [];
        const aiData = aiRes.value || {};
        const spamData = spamRes.value || { score: 0 };

        const sentiment = sentimentData.label || "UNKNOWN";
        const sentimentScore = sentimentData.score ?? 0.5;
        const namedEntities = mergeSubwordTokens(Array.isArray(nerData) ? nerData : nerData.entities || []);

        const aiDetection = {
          ai_probability: aiData.ai_probability ?? 0.5,
          label: aiData.label ?? "Unknown",
          raw: aiData
        };

        const linkData = detectLinks(feedback);
        const promoData = detectPromotionalKeywords(feedback);
        const ratingPenalty = ratingSentimentPenalty(rating, sentiment);

        const authenticityScore = computeAuthenticity(
          sentimentScore,
          aiDetection.ai_probability,
          namedEntities,
          spamData.score ?? 0,
          linkData.has_link ? 0.05 : 0,
          promoData.is_promotional ? 0.05 : 0,
          ratingPenalty
        );

        const finalStatus = getFinalStatus(authenticityScore);

        const totalRuntime = Date.now() - modelStart;

        // Step 3: Save review with batch reference
        await ReviewLog.create({
          username,
          rating,
          feedback,
          sentiment: { label: sentiment, score: sentimentScore },
          rating_sentiment_consistency: ratingPenalty > 0 ? "inconsistent" : "consistent",
          named_entities: {
            count: namedEntities.length,
            list: namedEntities.map(e => e.word),
            classification: classifyFeedbackByNER(namedEntities),
            raw_output: nerData
          },
          ai_detection: aiDetection,
          spam_detection: spamData,
          link_detection: linkData,
          promotional_keywords: promoData,
          authenticity: {score: authenticityScore, status: finalStatus},
          batch_id: batch._id,
          model_runtime_ms: totalRuntime
        });

        return { username, finalStatus, authenticityScore };
      })
    );

    // Step 4: Compute batch summary
    const successful = results.filter(r => r.status === "fulfilled").map(r => r.value);
    const genuineCount = successful.filter(r => r.finalStatus === "highly_authentic" || r.finalStatus === "moderately_authentic").length;
    const suspiciousCount = successful.filter(r => r.finalStatus === "suspicious").length;
    const total = successful.length;

    const genuinePercentage = ((genuineCount / total) * 100).toFixed(2);
    const suspiciousPercentage = ((suspiciousCount / total) * 100).toFixed(2);

    // Step 5: Update batch summary
    await Batch.findByIdAndUpdate(batch._id, {
      status: "Completed",
      genuine_percentage: genuinePercentage,
      suspicious_percentage: suspiciousPercentage,
    });

    const totalDuration = Date.now() - startTime;

    return res.status(200).json({
      status: "success",
      batch_name,
      total_reviews: total,
      genuine_percentage: genuinePercentage,
      suspicious_percentage: suspiciousPercentage,
      total_runtime_ms: totalDuration,
      successful,
      successful_count: successful.length,
    });

  } catch (error) {
    console.error("Controller error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error",
      details: error.message
    });
  }
};
