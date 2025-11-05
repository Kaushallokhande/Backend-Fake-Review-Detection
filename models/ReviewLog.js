import mongoose from "mongoose";

const ReviewLogSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User"
  },
  username: String,
  rating: Number,
  feedback: String,
  sentiment: {
    label: String,
    score: Number
  },
  rating_sentiment_consistency: String,
  named_entities: {
    count: Number,
    list: [String],
    classification: String,
    raw_output: Array
  },
  ai_detection: {
    ai_probability: Number,
    label: String,
    raw: {
      ai_probability: Number,
      label: String
    }
  },
  spam_detection: {
    label: String,
    score: Number
  },
  link_detection: {
    count: Number,
    urls: [String],
    has_link: Boolean
  },
  promotional_keywords: {
    count: Number,
    keywords: [String],
    is_promotional: Boolean
  },
  authenticity: {
    score: Number,
    status: String
  },
  runtime_ms: {
    total: Number,
    since_server_start: Number
  },
  batch_id: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Batch"
  },
  model_runtime_ms: Number,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model("ReviewLog", ReviewLogSchema);
