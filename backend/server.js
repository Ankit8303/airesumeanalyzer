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
  if (!origin) return true; // server-to-server, health checks and same-origin requests
  const normalized = origin.trim().replace(/\/$/, "");
  if (allowedOrigins.has(normalized)) return true;
  // Allow Vercel preview URLs belonging to this frontend project only.
  return /^https:\/\/airesumeanalyzer-frontend(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized);
}

app.use(express.json());
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) return callback(null, true);
      console.warn("Blocked CORS origin:", origin);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    optionsSuccessStatus: 204,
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
