import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";
import ReviewLog from "./models/ReviewLog.js";
import reviewRoute from "./routes/reviewRoutes.js";
import { analyzeReview } from "./services/reviewAnalyzer.js";
import fs from "fs";

dotenv.config();
const app = express();
app.use(express.json());

app.use(
  cors({
    origin: "*", // allows all origins — adjust in production if necessary
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);


mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.error(err));

app.post("/analyze", async (req, res) => {
  try {
    const { username, review } = req.body;
    const result = await analyzeReview(username, review, process.env.HUGGINGFACE_API_KEY);
    const saved = await ReviewLog.create(result);
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/batch", async (req, res) => {
  const data = JSON.parse(fs.readFileSync("./data/sample_reviews.json"));
  const apiKey = process.env.HUGGINGFACE_API_KEY;

  const results = await Promise.allSettled(
    data.map((d) => analyzeReview(d.username, d.review, apiKey))
  );

  const valid = results
    .filter((r) => r.status === "fulfilled")
    .map((r) => r.value);

  await ReviewLog.insertMany(valid);
  res.json(valid);
});

app.use("/reviews", reviewRoute);

app.listen(process.env.PORT, () =>
  console.log(`Server running on port ${process.env.PORT}`)
);
