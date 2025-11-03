import Batch from "../models/Batch.js";
import ReviewLog from "../models/ReviewLog.js";
import { analyzeReviews } from "./reviewController.js";

export const createBatch = async (req, res) => {
    try {
        const { batch_name, reviews } = req.body;

        if (!batch_name || !Array.isArray(reviews)) {
            return res.status(400).json({ message: "batch_name and reviews required" });
        }

        // Step 1: create pending batch
        const newBatch = await Batch.create({
            batch_name,
            total_reviews: reviews.length,
            status: "pending",
        });

        // Step 2: analyze reviews (reuse existing logic)
        const fakeRes = {
            status: () => fakeRes,
            json: (data) => data,
        };
        const analyzed = await analyzeReviews({ body: { reviews, batch_id: newBatch._id } }, fakeRes);

        // Step 3: compute stats
        const genuine = analyzed.results.filter(
            (r) => r.authenticity.status === "highly_authentic" || r.authenticity.status === "moderately_authentic"
        ).length;
        const suspicious = analyzed.results.length - genuine;

        const genuinePercentage = ((genuine / analyzed.results.length) * 100).toFixed(2);
        const suspiciousPercentage = ((suspicious / analyzed.results.length) * 100).toFixed(2);

        // Step 4: update batch
        newBatch.status = "completed";
        newBatch.genuine_percentage = genuinePercentage;
        newBatch.suspicious_percentage = suspiciousPercentage;
        newBatch.total_runtime_ms = analyzed.total_runtime_ms;
        await newBatch.save();

        res.status(201).json({
            message: "Batch analyzed successfully",
            batch: newBatch,
            summary: analyzed,
        });
    } catch (error) {
        console.error("createBatch error:", error);
        res.status(500).json({ message: error.message });
    }
};

export const getAllBatches = async (req, res) => {
    try {
        const { status } = req.query;
        let filter = {};

        if (status) filter.status = status;

        const batches = await Batch.find(filter).sort({ uploaded_at: -1 });
        res.status(200).json(batches);
    } catch (error) {
        console.error("Error fetching batches:", error);
        res.status(500).json({ error: "Failed to fetch batches" });
    }
};

export const getBatchById = async (req, res) => {
    try {
        const batch = await Batch.findById(req.params.id);
        if (!batch) return res.status(404).json({ message: "Batch not found" });

        const reviews = await ReviewLog.find({ batch_id: batch._id });
        res.json({ batch, reviews });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

export const deleteBatchById = async (req, res) => {
    try {
        const batch = await Batch.findById(req.params.id);
        if (!batch) return res.status(404).json({ message: "Batch not found" });

        await ReviewLog.deleteMany({ batch_id: batch._id });
        await Batch.findByIdAndDelete(batch._id);

        res.json({ message: "Batch and its reviews deleted" });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};
