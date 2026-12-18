import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pdfParse = require("pdf-parse");
import generateInterviewReport, {
  evaluateCandidateAnswer,
  generateAdditionalQuestions,
  generateMockOpener,
  generateMockNextTurn,
  generateMockDebrief,
  generateResumeHtml,
  generatePdfFromPuppeteer,
} from "../services/ai.services.js";
import interviewReportModel from "../models/interviewReport.model.js";

const VALID_EXPERIENCE_LEVELS = ["fresher", "mid", "senior"];
const VALID_INTERVIEW_ROUNDS = [
  "full_loop",
  "technical",
  "system_design",
  "behavioral",
];
const VALID_QUESTION_CATEGORIES = ["technical", "behavioral"];
const UNREADABLE_PDF_MESSAGE =
  "Could not extract readable text from this PDF (it may be scanned or image-based). Please upload a text-based PDF or paste your experience in Self-Description.";
const INVALID_PDF_MESSAGE =
  "Unable to read this PDF file (it may be corrupted, password-protected, or invalid). Please upload a standard text-based PDF or paste your details in Self-Description.";

class PdfExtractionError extends Error {
  constructor(cause) {
    super(INVALID_PDF_MESSAGE, { cause });
    this.name = "PdfExtractionError";
  }
}

async function extractTextFromPdfBuffer(buffer) {
  try {
    const data = await pdfParse(buffer);
    return typeof data?.text === "string" ? data.text : "";
  } catch (error) {
    throw new PdfExtractionError(error);
  }
}

/**
 * @description controller to extract and validate readable text from an uploaded resume PDF
 */
export async function extractResumeTextController(req, res) {
  try {
    if (!req.file?.buffer) {
      return res.status(400).json({
        success: false,
        message: "Resume PDF file is required",
      });
    }

    const rawText = await extractTextFromPdfBuffer(req.file.buffer);
    const trimmed = rawText.trim();

    if (trimmed.length < 50) {
      return res.status(400).json({
        success: false,
        message: UNREADABLE_PDF_MESSAGE,
      });
    }

    return res.status(200).json({
      success: true,
      text: trimmed,
      charCount: trimmed.length,
    });
  } catch (error) {
    if (error instanceof PdfExtractionError) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    console.error("Error in extractResumeTextController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to extract text from resume PDF",
      error: error.message,
    });
  }
}

/**
 * @description controller to generate report based on user self description, resume and job description
 */
export async function generateInterviewReportController(req, res) {
  try {
    const {
      selfDescription = "",
      jobDescription = "",
      experienceLevel,
      interviewRound,
      extractedResumeText = "",
    } = req.body || {};

    const trimmedJobDescription =
      typeof jobDescription === "string" ? jobDescription.trim() : "";
    const trimmedSelfDescription =
      typeof selfDescription === "string" ? selfDescription.trim() : "";
    const trimmedExtractedResume =
      typeof extractedResumeText === "string" ? extractedResumeText.trim() : "";

    if (!trimmedJobDescription) {
      return res.status(400).json({
        success: false,
        message: "Job Description is required",
      });
    }

    let resumeContent = "";

    if (trimmedExtractedResume.length > 0) {
      resumeContent = trimmedExtractedResume;
    } else if (req.file?.buffer) {
      const rawText = await extractTextFromPdfBuffer(req.file.buffer);
      resumeContent = rawText.trim();

      if (resumeContent.length < 50 && !trimmedSelfDescription) {
        return res.status(400).json({
          success: false,
          message: UNREADABLE_PDF_MESSAGE,
        });
      }
    }

    if (!resumeContent && !trimmedSelfDescription) {
      return res.status(400).json({
        success: false,
        message: "Either Resume or Self Description is required",
      });
    }

    const safeExperienceLevel = VALID_EXPERIENCE_LEVELS.includes(
      experienceLevel,
    )
      ? experienceLevel
      : "mid";
    const safeInterviewRound = VALID_INTERVIEW_ROUNDS.includes(interviewRound)
      ? interviewRound
      : "full_loop";

    //! call to AI services
    const interviewReportByAi = await generateInterviewReport({
      resume: resumeContent,
      selfDescription: trimmedSelfDescription,
      jobDescription: trimmedJobDescription,
      experienceLevel: safeExperienceLevel,
      interviewRound: safeInterviewRound,
    });

    //! save new report in mongoDb database
    const interviewReport = await interviewReportModel.create({
      resume: resumeContent,
      selfDescription: trimmedSelfDescription,
      jobDescription: trimmedJobDescription,
      experienceLevel: safeExperienceLevel,
      interviewRound: safeInterviewRound,
      ...interviewReportByAi,
    });

    return res.status(201).json({
      success: true,
      message: "interview report generated successfully",
      interviewReport,
    });
  } catch (error) {
    if (error instanceof PdfExtractionError) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }
    console.error("Error in generateInterviewReportController:", error);
    const status = Number(error?.status);
    const safeStatus = [400, 401, 403, 408, 429, 502, 503, 504].includes(status)
      ? status
      : 500;
    return res.status(safeStatus).json({
      success: false,
      message: safeStatus === 503
        ? "AI service is temporarily busy. Please retry in 30–60 seconds."
        : safeStatus === 502
          ? "AI service returned an invalid response. Please retry."
          : "Failed to generate interview strategy.",
    });
  }
}

/**
 * @description controller to get interview report by interviewId
 */
export const getInterviewReportByIdController = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const interviewReport = await interviewReportModel.findById(interviewId);

    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "interview report fetched successfully",
      interviewReport,
    });
  } catch (error) {
    console.error("Error in getInterviewReportByIdController:", error);
    return res.status(500).json({
      success: false,
      message: "error in fetching report by id",
      error: error.message,
    });
  }
};

/**
 * @description controller to get all interview reports of logged in user.
 */
export const getAllInterviewReportController = async (req, res) => {
  try {
    const interviewReports = await interviewReportModel
      .find({})
      .sort({ createdAt: -1 })
      .select(
        "-resume -selfDescription -jobDescription -__v -technicalQuestion -behavioralQuestion -skillGap -preprationPlan -generatedResumeHtml -mockInterviews -keywordVerification",
      );

    return res.status(200).json({
      success: true,
      message: "interview reports fetched successfully",
      interviewReports,
    });
  } catch (error) {
    console.error("Error in getAllInterviewReportController:", error);
    return res.status(500).json({
      success: false,
      message: "error fetching all reports",
      error: error.message,
    });
  }
};

/**
 * @description controller to delete a report of logged in user.
 */
export const deleteInterviewReportController = async (req, res) => {
  try {
    const { interviewId } = req.params;

    const deletedReport =
      await interviewReportModel.findByIdAndDelete(interviewId);

    if (!deletedReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "interview report deleted successfully",
    });
  } catch (error) {
    console.error("Error in deleteInterviewReportController:", error);
    return res.status(500).json({
      success: false,
      message: "error deleting report",
      error: error.message,
    });
  }
};

/**
 * @description controller to evaluate a candidate's answer for a question in an interview report
 */
export const evaluateAnswerController = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { category, questionIndex, userAnswer } = req.body;

    if (!VALID_QUESTION_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category. Must be 'technical' or 'behavioral'.",
      });
    }

    const parsedIndex =
      typeof questionIndex === "number"
        ? questionIndex
        : Number.parseInt(questionIndex, 10);
    if (!Number.isInteger(parsedIndex) || parsedIndex < 0) {
      return res.status(400).json({
        success: false,
        message: "questionIndex must be a non-negative integer.",
      });
    }

    const trimmedAnswer =
      typeof userAnswer === "string" ? userAnswer.trim() : "";
    if (!trimmedAnswer) {
      return res.status(400).json({
        success: false,
        message: "userAnswer is required and cannot be empty.",
      });
    }

    const interviewReport = await interviewReportModel.findById(interviewId);
    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const questionField =
      category === "technical" ? "technicalQuestion" : "behavioralQuestion";
    const questionList = interviewReport[questionField] || [];

    if (parsedIndex >= questionList.length) {
      return res.status(400).json({
        success: false,
        message: `questionIndex out of bounds for ${questionField}.`,
      });
    }

    const targetQuestion = questionList[parsedIndex];

    const evalResult = await evaluateCandidateAnswer({
      question: targetQuestion.question,
      intention: targetQuestion.intention,
      modelAnswer: targetQuestion.answer,
      userAnswer: trimmedAnswer,
      jobDescription: interviewReport.jobDescription,
      experienceLevel: interviewReport.experienceLevel || "mid",
      category,
    });

    const evaluation = {
      ...evalResult,
      evaluatedAt: new Date(),
    };

    targetQuestion.userAnswer = trimmedAnswer;
    targetQuestion.evaluation = evaluation;
    interviewReport.markModified(questionField);

    await interviewReport.save();

    return res.status(200).json({
      success: true,
      evaluation,
      interviewReport,
    });
  } catch (error) {
    console.error("Error in evaluateAnswerController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to evaluate answer",
      error: error.message,
    });
  }
};

/**
 * @description controller to generate and append additional interview questions
 */
export const generateMoreQuestionsController = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { category, focusTopic = "", count = 3 } = req.body;

    if (!VALID_QUESTION_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid category. Must be 'technical' or 'behavioral'.",
      });
    }

    const rawCount = Number(count);
    const clampedCount = Number.isFinite(rawCount)
      ? Math.min(5, Math.max(1, Math.round(rawCount)))
      : 3;
    const trimmedFocusTopic =
      typeof focusTopic === "string" ? focusTopic.trim() : "";

    const interviewReport = await interviewReportModel.findById(interviewId);
    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const questionField =
      category === "technical" ? "technicalQuestion" : "behavioralQuestion";
    const existingList = interviewReport[questionField] || [];

    const addedQuestions = await generateAdditionalQuestions({
      resume: interviewReport.resume,
      selfDescription: interviewReport.selfDescription,
      jobDescription: interviewReport.jobDescription,
      experienceLevel: interviewReport.experienceLevel || "mid",
      interviewRound: interviewReport.interviewRound || "full_loop",
      category,
      existingQuestions: existingList.map((item) => item.question),
      focusTopic: trimmedFocusTopic,
      count: clampedCount,
    });

    interviewReport[questionField].push(...addedQuestions);
    await interviewReport.save();

    return res.status(200).json({
      success: true,
      addedQuestions,
      interviewReport,
    });
  } catch (error) {
    console.error("Error in generateMoreQuestionsController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate additional questions",
      error: error.message,
    });
  }
};

/**
 * @description controller to toggle completion state of a preparation roadmap task
 */
export const toggleRoadmapTaskController = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { dayIndex, taskIndex, completed } = req.body;

    if (typeof completed !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "completed must be a boolean.",
      });
    }

    const parsedDayIndex =
      typeof dayIndex === "number" ? dayIndex : Number.parseInt(dayIndex, 10);
    const parsedTaskIndex =
      typeof taskIndex === "number"
        ? taskIndex
        : Number.parseInt(taskIndex, 10);

    if (!Number.isInteger(parsedDayIndex) || parsedDayIndex < 0) {
      return res.status(400).json({
        success: false,
        message: "dayIndex must be a non-negative integer.",
      });
    }

    if (!Number.isInteger(parsedTaskIndex) || parsedTaskIndex < 0) {
      return res.status(400).json({
        success: false,
        message: "taskIndex must be a non-negative integer.",
      });
    }

    const interviewReport = await interviewReportModel.findById(interviewId);
    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const plan = interviewReport.preprationPlan || [];
    if (parsedDayIndex >= plan.length) {
      return res.status(400).json({
        success: false,
        message: "dayIndex out of bounds.",
      });
    }

    const dayPlan = plan[parsedDayIndex];
    const tasks = dayPlan.tasks || [];
    if (parsedTaskIndex >= tasks.length) {
      return res.status(400).json({
        success: false,
        message: "taskIndex out of bounds.",
      });
    }

    const currentIndices = Array.isArray(dayPlan.completedTaskIndices)
      ? dayPlan.completedTaskIndices
      : [];

    if (completed) {
      if (!currentIndices.includes(parsedTaskIndex)) {
        dayPlan.completedTaskIndices = [...currentIndices, parsedTaskIndex].sort(
          (a, b) => a - b,
        );
      }
    } else {
      dayPlan.completedTaskIndices = currentIndices.filter(
        (idx) => idx !== parsedTaskIndex,
      );
    }

    interviewReport.markModified("preprationPlan");
    await interviewReport.save();

    return res.status(200).json({
      success: true,
      interviewReport,
    });
  } catch (error) {
    console.error("Error in toggleRoadmapTaskController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update roadmap task status",
      error: error.message,
    });
  }
};

async function getOrGenerateResumeHtml(interviewReport, regenerate) {
  let html = interviewReport.generatedResumeHtml;

  if (regenerate || !html?.trim()) {
    const { resume, selfDescription, jobDescription } = interviewReport;
    html = await generateResumeHtml({
      resume,
      selfDescription,
      jobDescription,
    });
    interviewReport.generatedResumeHtml = html;
    await interviewReport.save();
  }

  return html;
}

/**
 * @description controller to preview or regenerate ATS-friendly resume HTML
 */
export const previewResumeHtmlController = async (req, res) => {
  try {
    const { interviewReportId } = req.params;
    const regenerate = req.body?.regenerate === true;

    const interviewReport =
      await interviewReportModel.findById(interviewReportId);

    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const html = await getOrGenerateResumeHtml(interviewReport, regenerate);

    return res.status(200).json({
      success: true,
      html,
    });
  } catch (error) {
    console.error("Error in previewResumeHtmlController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate resume preview HTML",
      error: error.message,
    });
  }
};

/**
 * @description controller to generate resume PDF based on user self description, resume and job description.
 */
export const generateResumePdfController = async (req, res) => {
  try {
    const { interviewReportId } = req.params;
    const regenerate = req.body?.regenerate === true;

    const interviewReport =
      await interviewReportModel.findById(interviewReportId);

    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const html = await getOrGenerateResumeHtml(interviewReport, regenerate);

    const pdfBuffer = await generatePdfFromPuppeteer(html);

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="resume_${interviewReportId}.pdf"`,
    });
    return res.send(pdfBuffer);
  } catch (error) {
    console.error("Error in generateResumePdfController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate resume PDF",
      error: error.message,
    });
  }
};

function applyDurationSeconds(session, durationSeconds) {
  if (
    typeof durationSeconds === "number" &&
    Number.isFinite(durationSeconds) &&
    durationSeconds >= 0
  ) {
    session.durationSeconds = Math.round(durationSeconds);
  }
}

async function finalizeMockSessionWithDebrief(interviewReport, session) {
  const debrief = await generateMockDebrief({
    title: interviewReport.title,
    jobDescription: interviewReport.jobDescription,
    experienceLevel: interviewReport.experienceLevel || "mid",
    roundType: session.roundType,
    messages: session.messages,
  });

  const now = new Date();
  session.status = "completed";
  session.completedAt = now;
  session.debrief = {
    ...debrief,
    evaluatedAt: now,
  };

  interviewReport.markModified("mockInterviews");
  await interviewReport.save();
}

/**
 * @description controller to start a live multi-turn mock interview session
 */
export const startMockInterviewController = async (req, res) => {
  try {
    const { interviewId } = req.params;
    const { roundType, maxTurns } = req.body || {};

    const interviewReport = await interviewReportModel.findById(interviewId);
    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const safeRoundType = VALID_INTERVIEW_ROUNDS.includes(roundType)
      ? roundType
      : interviewReport.interviewRound || "full_loop";

    const hasMaxTurns =
      maxTurns !== undefined && maxTurns !== null && maxTurns !== "";
    const parsedMaxTurns = hasMaxTurns ? Number(maxTurns) : NaN;
    const safeMaxTurns = Number.isFinite(parsedMaxTurns)
      ? Math.min(8, Math.max(3, Math.round(parsedMaxTurns)))
      : 6;

    const opener = await generateMockOpener({
      title: interviewReport.title,
      jobDescription: interviewReport.jobDescription,
      resume: interviewReport.resume,
      selfDescription: interviewReport.selfDescription,
      experienceLevel: interviewReport.experienceLevel || "mid",
      roundType: safeRoundType,
      skillGaps: interviewReport.skillGap || [],
      maxTurns: safeMaxTurns,
    });

    interviewReport.mockInterviews.push({
      roundType: safeRoundType,
      status: "in_progress",
      maxTurns: safeMaxTurns,
      currentTurn: 1,
      startedAt: new Date(),
      completedAt: null,
      durationSeconds: 0,
      messages: [
        {
          role: "interviewer",
          content: opener.greetingAndQuestion,
          focusArea: opener.focusArea,
          turnNumber: 1,
        },
      ],
      debrief: null,
    });

    const createdSession =
      interviewReport.mockInterviews[interviewReport.mockInterviews.length - 1];
    interviewReport.markModified("mockInterviews");
    await interviewReport.save();

    return res.status(201).json({
      success: true,
      session: createdSession,
      interviewReport,
    });
  } catch (error) {
    console.error("Error in startMockInterviewController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to start mock interview session",
      error: error.message,
    });
  }
};

/**
 * @description controller to submit a candidate reply in a live mock interview session
 */
export const replyMockInterviewController = async (req, res) => {
  try {
    const { interviewId, sessionId } = req.params;
    const { answer = "", codeSnippet = "", durationSeconds } = req.body || {};

    const trimmedAnswer = typeof answer === "string" ? answer.trim() : "";
    const trimmedCode =
      typeof codeSnippet === "string" ? codeSnippet.trim() : "";

    if (!trimmedAnswer && !trimmedCode) {
      return res.status(400).json({
        success: false,
        message: "Please provide an answer or code/architecture notes.",
      });
    }

    const interviewReport = await interviewReportModel.findById(interviewId);
    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const session = interviewReport.mockInterviews.id(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Mock interview session not found",
      });
    }

    if (session.status !== "in_progress") {
      return res.status(400).json({
        success: false,
        message: "This mock interview session is already completed.",
      });
    }

    session.messages.push({
      role: "candidate",
      content: trimmedAnswer || "(Submitted code/architecture notes)",
      codeSnippet: trimmedCode,
      turnNumber: session.currentTurn,
    });

    applyDurationSeconds(session, durationSeconds);

    if (session.currentTurn >= session.maxTurns) {
      await finalizeMockSessionWithDebrief(interviewReport, session);
      return res.status(200).json({
        success: true,
        completed: true,
        session,
        interviewReport,
      });
    }

    const nextTurn = await generateMockNextTurn({
      title: interviewReport.title,
      jobDescription: interviewReport.jobDescription,
      resume: interviewReport.resume,
      selfDescription: interviewReport.selfDescription,
      experienceLevel: interviewReport.experienceLevel || "mid",
      roundType: session.roundType,
      messages: session.messages,
      currentTurn: session.currentTurn,
      maxTurns: session.maxTurns,
      skillGaps: interviewReport.skillGap || [],
    });

    session.currentTurn += 1;
    session.messages.push({
      role: "interviewer",
      content: nextTurn.interviewerReply,
      focusArea: nextTurn.focusArea,
      turnNumber: session.currentTurn,
    });

    interviewReport.markModified("mockInterviews");
    await interviewReport.save();

    return res.status(200).json({
      success: true,
      completed: false,
      session,
      interviewReport,
    });
  } catch (error) {
    console.error("Error in replyMockInterviewController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to process mock interview reply",
      error: error.message,
    });
  }
};

/**
 * @description controller to end a live mock interview early and generate a debrief
 */
export const endMockInterviewController = async (req, res) => {
  try {
    const { interviewId, sessionId } = req.params;
    const { durationSeconds } = req.body || {};

    const interviewReport = await interviewReportModel.findById(interviewId);
    if (!interviewReport) {
      return res.status(404).json({
        success: false,
        message: "interview report not found",
      });
    }

    const session = interviewReport.mockInterviews.id(sessionId);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: "Mock interview session not found",
      });
    }

    if (session.status === "completed") {
      return res.status(200).json({
        success: true,
        session,
        interviewReport,
      });
    }

    const hasCandidateReply = session.messages.some(
      (msg) => msg.role === "candidate",
    );
    if (!hasCandidateReply) {
      return res.status(400).json({
        success: false,
        message:
          "Please answer at least one question before ending for a debrief.",
      });
    }

    applyDurationSeconds(session, durationSeconds);
    await finalizeMockSessionWithDebrief(interviewReport, session);

    return res.status(200).json({
      success: true,
      session,
      interviewReport,
    });
  } catch (error) {
    console.error("Error in endMockInterviewController:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to end mock interview session",
      error: error.message,
    });
  }
};

export default generateInterviewReportController;
