import express from "express";
import {
  createBatch,
  getAllBatches,
  getBatchById,
  deleteBatchById,
} from "../controllers/batchController.js";

const router = express.Router();

router.post("/", createBatch);


router.get("/", getAllBatches);
router.get("/:id", getBatchById);
router.delete("/:id", deleteBatchById); 

export default router;
