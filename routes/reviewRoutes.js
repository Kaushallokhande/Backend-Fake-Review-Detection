import express from "express";
import { analyzeReviews } from "../controllers/reviewController.js";

const router = express.Router();

router.post("/", analyzeReviews);

export default router;
