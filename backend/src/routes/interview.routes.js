import express from "express";
import upload from "../middleware/file.middleware.js";
import {
  extractResumeTextController,
  generateInterviewReportController,
  getInterviewReportByIdController,
  getAllInterviewReportController,
  deleteInterviewReportController,
  evaluateAnswerController,
  generateMoreQuestionsController,
  toggleRoadmapTaskController,
  previewResumeHtmlController,
  generateResumePdfController,
  startMockInterviewController,
  replyMockInterviewController,
  endMockInterviewController,
} from "../controllers/interview.controller.js";

const interviewRoute = express.Router();

/**
 * @route POST /api/interview/
 * @description generate new interview report on the basis of user self description, resume pdf and job description
 * @access public
 */
interviewRoute.post(
  "/",
  upload.single("resume"),
  generateInterviewReportController,
);

/**
 * @route POST /api/interview/extract-resume
 * @description extract and validate readable text from an uploaded resume PDF
 * @access public
 */
interviewRoute.post(
  "/extract-resume",
  upload.single("resume"),
  extractResumeTextController,
);

/**
 * @route GET /api/interview/report/:interviewId
 * @description get interview report by interview
 * @access public
 */
interviewRoute.get("/report/:interviewId", getInterviewReportByIdController);

/**
 * @route GET /api/interview/
 * @description get all interview reports.
 * @access public
 */
interviewRoute.get("/", getAllInterviewReportController);

/**
 * @route DELETE /api/interview/:interviewId
 * @description delete interview report by id.
 * @access public
 */
interviewRoute.delete("/:interviewId", deleteInterviewReportController);

/**
 * @route POST /api/interview/:interviewId/evaluate
 * @description evaluate candidate answer for a specific question
 * @access public
 */
interviewRoute.post("/:interviewId/evaluate", evaluateAnswerController);

/**
 * @route POST /api/interview/:interviewId/questions
 * @description generate additional questions for technical or behavioral category
 * @access public
 */
interviewRoute.post("/:interviewId/questions", generateMoreQuestionsController);

/**
 * @route PATCH /api/interview/:interviewId/roadmap
 * @description toggle task completion status in preparation roadmap
 * @access public
 */
interviewRoute.patch("/:interviewId/roadmap", toggleRoadmapTaskController);

/**
 * @route POST /api/interview/resume/preview/:interviewReportId
 * @description preview or regenerate ATS-friendly resume HTML
 * @access public
 */
interviewRoute.post(
  "/resume/preview/:interviewReportId",
  previewResumeHtmlController,
);

/**
 * @route POST /api/interview/resume/pdf/:interviewReportId
 * @description generate resume pdf on the basis of user self description, resume and job description
 * @access public
 */
interviewRoute.post(
  "/resume/pdf/:interviewReportId",
  generateResumePdfController,
);

/**
 * @route POST /api/interview/:interviewId/mock/start
 * @description start a live multi-turn mock interview session
 * @access public
 */
interviewRoute.post("/:interviewId/mock/start", startMockInterviewController);

/**
 * @route POST /api/interview/:interviewId/mock/:sessionId/reply
 * @description submit candidate reply and receive next interviewer turn or final debrief
 * @access public
 */
interviewRoute.post(
  "/:interviewId/mock/:sessionId/reply",
  replyMockInterviewController,
);

/**
 * @route POST /api/interview/:interviewId/mock/:sessionId/end
 * @description end an in-progress mock interview session and generate final debrief
 * @access public
 */
interviewRoute.post(
  "/:interviewId/mock/:sessionId/end",
  endMockInterviewController,
);

export default interviewRoute;
