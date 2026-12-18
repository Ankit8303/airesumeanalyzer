import mongoose from "mongoose";

const questionEvaluationSchema = new mongoose.Schema(
  {
    score: Number,
    verdict: String,
    strengths: [String],
    missingPoints: [String],
    starFeedback: String,
    improvedAnswer: String,
    evaluatedAt: Date,
  },
  {
    _id: false,
  },
);

const technicalQuestionSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, "question is required"],
    },
    intention: {
      type: String,
      required: [true, "intention is required"],
    },
    answer: {
      type: String,
      required: [true, "answer is required"],
    },
    userAnswer: {
      type: String,
      default: "",
    },
    evaluation: {
      type: questionEvaluationSchema,
      default: null,
    },
  },
  {
    _id: false,
  },
);

const behavioralQuestionSchema = new mongoose.Schema(
  {
    question: {
      type: String,
      required: [true, "question is required"],
    },
    intention: {
      type: String,
      required: [true, "intention is required"],
    },
    answer: {
      type: String,
      required: [true, "answer is required"],
    },
    userAnswer: {
      type: String,
      default: "",
    },
    evaluation: {
      type: questionEvaluationSchema,
      default: null,
    },
  },
  {
    _id: false,
  },
);

const skillGapSchema = new mongoose.Schema(
  {
    skill: {
      type: String,
      required: [true, "skill is required"],
    },
    severity: {
      type: String,
      required: [true, "severity is required"],
      enum: ["low", "medium", "high"],
    },
    reason: {
      type: String,
      default: "",
    },
    actionStep: {
      type: String,
      default: "",
    },
  },
  {
    _id: false,
  },
);

const preprationPlanSchema = new mongoose.Schema({
  day: {
    type: String,
    required: [true, "day is required"],
  },
  focus: {
    type: String,
    required: [true, "focus is required"],
  },
  tasks: [
    {
      type: String,
      required: [true, "tasks is required"],
    },
  ],
  completedTaskIndices: {
    type: [Number],
    default: [],
  },
});

const resumeImprovementSchema = new mongoose.Schema(
  {
    section: {
      type: String,
      required: true,
    },
    original: {
      type: String,
      default: "",
    },
    improved: {
      type: String,
      required: true,
    },
    reason: {
      type: String,
      required: true,
    },
  },
  {
    _id: false,
  },
);

const mockMessageSchema = new mongoose.Schema({
  role: {
    type: String,
    enum: ["interviewer", "candidate"],
    required: true,
  },
  content: {
    type: String,
    required: true,
  },
  codeSnippet: {
    type: String,
    default: "",
  },
  turnNumber: {
    type: Number,
    default: 1,
  },
  focusArea: {
    type: String,
    default: "",
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
});

const mockDebriefSchema = new mongoose.Schema(
  {
    verdict: {
      type: String,
      enum: ["Hire", "Lean Hire", "Lean No Hire", "No Hire"],
      required: true,
    },
    overallScore: {
      type: Number,
      min: 0,
      max: 100,
      required: true,
    },
    rubric: {
      type: new mongoose.Schema(
        {
          technicalDepth: Number,
          problemSolving: Number,
          communication: Number,
          roleFit: Number,
        },
        {
          _id: false,
        },
      ),
      required: true,
    },
    strengths: [String],
    improvements: [String],
    nextSteps: [String],
    summary: String,
    evaluatedAt: Date,
  },
  {
    _id: false,
  },
);

const mockSessionSchema = new mongoose.Schema({
  roundType: {
    type: String,
    enum: ["full_loop", "technical", "system_design", "behavioral"],
    default: "full_loop",
  },
  status: {
    type: String,
    enum: ["in_progress", "completed"],
    default: "in_progress",
  },
  maxTurns: {
    type: Number,
    default: 6,
  },
  currentTurn: {
    type: Number,
    default: 1,
  },
  startedAt: {
    type: Date,
    default: Date.now,
  },
  completedAt: {
    type: Date,
    default: null,
  },
  durationSeconds: {
    type: Number,
    default: 0,
  },
  messages: {
    type: [mockMessageSchema],
    default: [],
  },
  debrief: {
    type: mockDebriefSchema,
    default: null,
  },
});

const interviewReportSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "title is required"],
    },
    jobDescription: {
      type: String,
      required: [true, "job description is required"],
    },
    resume: {
      type: String,
    },
    selfDescription: {
      type: String,
    },
    experienceLevel: {
      type: String,
      enum: ["fresher", "mid", "senior"],
      default: "mid",
    },
    interviewRound: {
      type: String,
      enum: ["full_loop", "technical", "system_design", "behavioral"],
      default: "full_loop",
    },
    matchScore: {
      type: Number,
      min: 0,
      max: 100,
    },
    scoreReasoning: {
      type: String,
      default: "",
    },
    matchedKeywords: {
      type: [String],
      default: [],
    },
    missingKeywords: {
      type: [String],
      default: [],
    },
    keywordVerification: {
      type: new mongoose.Schema(
        {
          totalChecked: Number,
          movedToMatched: Number,
          movedToMissing: Number,
          droppedUnlisted: Number,
          verifiedAt: Date,
        },
        { _id: false },
      ),
      default: null,
    },
    resumeImprovements: {
      type: [resumeImprovementSchema],
      default: [],
    },
    generatedResumeHtml: {
      type: String,
      default: "",
    },
    technicalQuestion: [technicalQuestionSchema],
    behavioralQuestion: [behavioralQuestionSchema],
    skillGap: [skillGapSchema],
    preprationPlan: [preprationPlanSchema],
    mockInterviews: {
      type: [mockSessionSchema],
      default: [],
    },
  },

  {
    timestamps: true,
  },
);

const interviewReportModel = new mongoose.model(
  "InterviewReport",
  interviewReportSchema,
);

export default interviewReportModel;
