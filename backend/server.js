import express from "express";
import dotenv from "dotenv";
import connectDb from "./src/config/db.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import interviewRoute from "./src/routes/interview.routes.js";
dotenv.config({ quiet: true });
const app = express();
const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  process.env.VERCEL_FRONTEND_LINK,
]
  .filter(Boolean)
  .map((origin) =>
    origin.startsWith("http://") || origin.startsWith("https://")
      ? origin
      : `https://${origin}`,
  );

app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);
//! interview api
app.use("/api/interview", interviewRoute);

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "server is running",
    allowedOrigins,
  });
});

const port = process.env.PORT || 5000;
app.listen(port, () => {
  connectDb();
  console.log(`server is running on port http://localhost:${port}`);
});
