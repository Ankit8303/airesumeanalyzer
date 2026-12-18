import { api } from "../../../services/api";

/**
 * @description Service to extract readable text from a resume PDF for preview and verification.
 */
export const extractResumeText = async (resumeFile) => {
  try {
    const formData = new FormData();
    formData.append("resume", resumeFile);

    const response = await api.post("/api/interview/extract-resume", formData);
    return response.data;
  } catch (error) {
    console.error("Error in extractResumeText:", error);
    throw error;
  }
};

/**
 * @description Service to generate interview report based on user self description, resume, job description, experience level, and interview round.
 */
export const generateInterviewReport = async ({
  jobDescription,
  resumeFile,
  selfDescription,
  extractedResumeText = "",
  experienceLevel = "mid",
  interviewRound = "full_loop",
}) => {
  try {
    const formData = new FormData();
    if (resumeFile) {
      formData.append("resume", resumeFile);
    }
    if (typeof extractedResumeText === "string" && extractedResumeText.trim()) {
      formData.append("extractedResumeText", extractedResumeText.trim());
    }
    formData.append("jobDescription", jobDescription);
    formData.append("selfDescription", selfDescription || "");
    formData.append("experienceLevel", experienceLevel || "mid");
    formData.append("interviewRound", interviewRound || "full_loop");

    const response = await api.post("/api/interview", formData);
    return response.data;
  } catch (error) {
    console.error("Error in generateInterviewReport:", error);
    throw error;
  }
};

/**
 * @description Service to get interview report by interviewId.
 */
export const getInterviewReportById = async (interviewId) => {
  try {
    const response = await api.get(`/api/interview/report/${interviewId}`);
    return response.data;
  } catch (error) {
    console.error("Error in getInterviewReportById:", error);
    throw error;
  }
};

/**
 * @description Service to get all interview reports of logged in user.
 */
export const getAllInterviewReport = async () => {
  try {
    const response = await api.get("/api/interview");
    return response.data;
  } catch (error) {
    console.error("Error in getAllInterviewReport:", error);
    throw error;
  }
};

/**
 * @description Service to evaluate a candidate's practice answer for a specific question.
 */
export const evaluateAnswer = async ({
  interviewId,
  category,
  questionIndex,
  userAnswer,
}) => {
  try {
    const response = await api.post(`/api/interview/${interviewId}/evaluate`, {
      category,
      questionIndex,
      userAnswer,
    });
    return response.data;
  } catch (error) {
    console.error("Error in evaluateAnswer:", error);
    throw error;
  }
};

/**
 * @description Service to generate additional practice questions for a category and optional focus topic.
 */
export const generateMoreQuestions = async ({
  interviewId,
  category,
  focusTopic = "",
  count = 3,
}) => {
  try {
    const response = await api.post(`/api/interview/${interviewId}/questions`, {
      category,
      focusTopic,
      count,
    });
    return response.data;
  } catch (error) {
    console.error("Error in generateMoreQuestions:", error);
    throw error;
  }
};

/**
 * @description Service to toggle completion of a preparation roadmap task.
 */
export const toggleRoadmapTask = async ({
  interviewId,
  dayIndex,
  taskIndex,
  completed,
}) => {
  try {
    const response = await api.patch(`/api/interview/${interviewId}/roadmap`, {
      dayIndex,
      taskIndex,
      completed,
    });
    return response.data;
  } catch (error) {
    console.error("Error in toggleRoadmapTask:", error);
    throw error;
  }
};

/**
 * @description Service to preview tailored HTML resume for an interview report.
 */
export const previewResumeHtml = async ({
  interviewId,
  regenerate = false,
}) => {
  try {
    const response = await api.post(
      `/api/interview/resume/preview/${interviewId}`,
      { regenerate },
    );
    return response.data;
  } catch (error) {
    console.error("Error in previewResumeHtml:", error);
    throw error;
  }
};

/**
 * @description Service to generate and download tailored resume PDF.
 */
export const generateResumePdf = async (
  interviewReportId,
  regenerate = false,
) => {
  try {
    const response = await api.post(
      `/api/interview/resume/pdf/${interviewReportId}`,
      { regenerate },
      {
        responseType: "blob",
      },
    );
    return response.data;
  } catch (error) {
    console.error("Error in generateResumePdf:", error);
    throw error;
  }
};

export const deleteInterviewReport = async (interviewId) => {
  try {
    const response = await api.delete(`/api/interview/${interviewId}`);
    return response.data;
  } catch (error) {
    console.error("Error in deleteInterviewReport:", error);
    throw error;
  }
};

/**
 * @description Service to start a new live multi-turn mock interview session.
 */
export const startMockInterview = async ({
  interviewId,
  roundType,
  maxTurns = 6,
}) => {
  try {
    const response = await api.post(`/api/interview/${interviewId}/mock/start`, {
      roundType,
      maxTurns,
    });
    return response.data;
  } catch (error) {
    console.error("Error in startMockInterview:", error);
    throw error;
  }
};

/**
 * @description Service to submit a candidate reply (and optional code/notes) for an active mock interview session.
 */
export const replyMockInterview = async ({
  interviewId,
  sessionId,
  answer,
  codeSnippet = "",
  durationSeconds = 0,
}) => {
  try {
    const response = await api.post(
      `/api/interview/${interviewId}/mock/${sessionId}/reply`,
      {
        answer,
        codeSnippet,
        durationSeconds,
      },
    );
    return response.data;
  } catch (error) {
    console.error("Error in replyMockInterview:", error);
    throw error;
  }
};

/**
 * @description Service to end an active mock interview session and generate a debrief scorecard.
 */
export const endMockInterview = async ({
  interviewId,
  sessionId,
  durationSeconds = 0,
}) => {
  try {
    const response = await api.post(
      `/api/interview/${interviewId}/mock/${sessionId}/end`,
      {
        durationSeconds,
      },
    );
    return response.data;
  } catch (error) {
    console.error("Error in endMockInterview:", error);
    throw error;
  }
};
