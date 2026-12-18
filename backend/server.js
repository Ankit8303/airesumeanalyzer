import express from "express";
import dotenv from "dotenv";
import connectDb from "./src/config/db.js";
import cookieParser from "cookie-parser";
import cors from "cors";
import interviewRoute from "./src/routes/interview.routes.js";

dotenv.config({ quiet: true });

const app = express();
const allowedOrigins = new Set(
  [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://airesumeanalyzer-frontend-seven.vercel.app",
    process.env.VERCEL_FRONTEND_LINK,
  ]
    .filter(Boolean)
    .map((origin) => origin.trim().replace(/\/$/, "").replace(/^http:\/\//, "https://")),
);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/$/, "");
  if (allowedOrigins.has(normalized)) return true;
  return /^https:\/\/airesumeanalyzer-frontend(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized);
}

app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) return callback(null, true);
    console.warn("Blocked CORS origin:", origin);
    return callback(new Error("Not allowed by CORS"));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204,
}));

// Vercel runs this middleware per invocation; local development connects on first request too.
app.use(async (req, res, next) => {
  try {
    await connectDb();
    next();
  } catch (error) {
    console.error("Database unavailable:", error.message);
    res.status(503).json({
      success: false,
      message: "Database is temporarily unavailable. Check MongoDB Atlas network access and credentials.",
    });
  }
});

app.use("/api/interview", interviewRoute);

app.get("/", (req, res) => {
  res.status(200).json({ success: true, message: "server is running", database: "connected" });
});

app.get("/health", (req, res) => {
  res.status(200).json({ success: true, database: "connected" });
});

const port = process.env.PORT || 5000;
if (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") {
  app.listen(port, () => console.log(`server is running on port ${port}`));
}

export default app;
