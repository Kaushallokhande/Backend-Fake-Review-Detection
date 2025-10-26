import mongoose from "mongoose";

const ReviewLogSchema = new mongoose.Schema({
  username: String,
  review: String,
  sentiment_score: Number,
  ai_detection: {
    ai_probability: Number,
    label: String,
  },
  authenticity_score: Number,
  model_runtime_ms: Number,
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model("ReviewLog", ReviewLogSchema);
