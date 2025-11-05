import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";
import reviewRoute from "./routes/reviewRoutes.js";
import batchRoute from "./routes/batchRoutes.js";
import userRoutes from "./routes/userRoutes.js";

dotenv.config();
const app = express();
app.use(express.json());

app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.error(err));

app.use("/batch", batchRoute);
app.use("/reviews", reviewRoute);
app.use("/users", userRoutes);

app.get("/health", (req, res) => {
  res.send("Server is healthy");
});
app.listen(process.env.PORT, () =>
  console.log(`Server running on port ${process.env.PORT}`)
);
