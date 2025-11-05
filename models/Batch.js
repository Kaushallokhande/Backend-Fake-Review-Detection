import mongoose from "mongoose";

const BatchSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    batch_name: {
        type: String,
        required: true
    },
    total_reviews: {
        type: Number,
        default: 0
    },
    uploaded_at: {
        type: Date,
        default: Date.now
    },
    status: {
        type: String,
        enum: ["Pending", "Processing", "Completed"],
        default: "Pending"
    },
    genuine_percentage: { type: Number, default: 0 },
    suspicious_percentage: { type: Number, default: 0 }
});

export default mongoose.model("Batch", BatchSchema);
