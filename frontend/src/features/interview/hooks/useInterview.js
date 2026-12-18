import { useCallback, useContext } from "react";
import toast from "react-hot-toast";
import { interviewContext } from "../interview.context-instance";
import {
  extractResumeText,
  generateInterviewReport,
  getInterviewReportById,
  getAllInterviewReport,
  generateResumePdf,
  deleteInterviewReport,
  evaluateAnswer,
  generateMoreQuestions,
  toggleRoadmapTask,
  previewResumeHtml,
  startMockInterview,
  replyMockInterview,
  endMockInterview,
} from "../services/interview.api";

export const useInterview = () => {
  const context = useContext(interviewContext);

  if (!context) {
    throw new Error("useInterview must be used within an interviewProvider!");
  }
  const { loading, setloading, report, setReport, reports, setReports } =
    context;

  const parseResumePreviewText = useCallback(async (resumeFile) => {
    const response = await extractResumeText(resumeFile);
    const extracted =
      typeof response === "string"
        ? response
        : (response?.text ??
          response?.extractedText ??
          response?.resumeText ??
          "");
    const normalized = typeof extracted === "string" ? extracted.trim() : "";
    if (!normalized) {
      throw new Error(
        "No readable text was found in this PDF. It may be scanned or image-based.",
      );
    }
    return normalized;
  }, []);

  const generateReport = useCallback(
    async ({
      jobDescription,
      resumeFile,
      selfDescription,
      extractedResumeText = "",
      experienceLevel = "mid",
      interviewRound = "full_loop",
    }) => {
      setloading(true);
      const toastId = toast.loading("Generating your interview strategy...");
      try {
        const response = await generateInterviewReport({
          jobDescription,
          resumeFile,
          selfDescription,
          extractedResumeText,
          experienceLevel,
          interviewRound,
        });
        setReport(response.interviewReport);
        toast.success("Report generated successfully", { id: toastId });
        return response.interviewReport;
      } catch (error) {
        console.error("Error in generateReport:", error);
        toast.error(
          error?.response?.data?.message || "Unable to generate report",
          { id: toastId },
        );
        throw error;
      } finally {
        setloading(false);
      }
    },
    [setloading, setReport],
  );

  const getReportById = useCallback(
    async (interviewId) => {
      setloading(true);
      try {
        const response = await getInterviewReportById(interviewId);
        setReport(response.interviewReport);
        return response.interviewReport;
      } catch (error) {
        console.error("Error in getReportById:", error);
        throw error;
      } finally {
        setloading(false);
      }
    },
    [setloading, setReport],
  );

  const getAllReports = useCallback(async () => {
    setloading(true);
    try {
      const response = await getAllInterviewReport();
      setReports(response.interviewReports || []);
      return response.interviewReports || [];
    } catch (error) {
      console.error("Error in getAllReports:", error);
      throw error;
    } finally {
      setloading(false);
    }
  }, [setloading, setReports]);

  const evaluateQuestionAnswer = useCallback(
    async ({ interviewId, category, questionIndex, userAnswer }) => {
      const toastId = toast.loading("Evaluating your answer...");
      try {
        const response = await evaluateAnswer({
          interviewId,
          category,
          questionIndex,
          userAnswer,
        });
        if (response?.interviewReport) {
          setReport(response.interviewReport);
        }
        toast.success("Answer evaluated!", { id: toastId });
        return response?.interviewReport;
      } catch (error) {
        console.error("Error in evaluateQuestionAnswer:", error);
        toast.error(
          error?.response?.data?.message || "Unable to evaluate answer",
          { id: toastId },
        );
        throw error;
      }
    },
    [setReport],
  );

  const generateExtraQuestions = useCallback(
    async ({ interviewId, category, focusTopic = "", count = 3 }) => {
      const toastId = toast.loading("Generating more practice questions...");
      try {
        const response = await generateMoreQuestions({
          interviewId,
          category,
          focusTopic,
          count,
        });
        if (response?.interviewReport) {
          setReport(response.interviewReport);
        }
        toast.success("Added new practice questions!", { id: toastId });
        return response?.interviewReport;
      } catch (error) {
        console.error("Error in generateExtraQuestions:", error);
        toast.error(
          error?.response?.data?.message || "Unable to generate questions",
          { id: toastId },
        );
        throw error;
      }
    },
    [setReport],
  );

  const toggleTaskCompletion = useCallback(
    async ({ interviewId, dayIndex, taskIndex, completed }) => {
      let previousReport = null;
      setReport((prev) => {
        previousReport = prev;
        if (!prev || !Array.isArray(prev.preprationPlan)) return prev;
        const updatedPlan = prev.preprationPlan.map((plan, idx) => {
          if (idx !== dayIndex) return plan;
          const existing = Array.isArray(plan.completedTaskIndices)
            ? plan.completedTaskIndices
            : [];
          const nextIndices = completed
            ? Array.from(new Set([...existing, taskIndex]))
            : existing.filter((item) => item !== taskIndex);
          return { ...plan, completedTaskIndices: nextIndices };
        });
        return { ...prev, preprationPlan: updatedPlan };
      });

      try {
        const response = await toggleRoadmapTask({
          interviewId,
          dayIndex,
          taskIndex,
          completed,
        });
        if (response?.interviewReport) {
          setReport(response.interviewReport);
        }
        return response?.interviewReport;
      } catch (error) {
        console.error("Error in toggleTaskCompletion:", error);
        if (previousReport) {
          setReport(previousReport);
        }
        toast.error(
          error?.response?.data?.message || "Unable to update roadmap task",
        );
        throw error;
      }
    },
    [setReport],
  );

  const fetchResumePreview = useCallback(
    async ({ interviewId, regenerate = false }) => {
      try {
        const response = await previewResumeHtml({ interviewId, regenerate });
        return { html: response?.html || "" };
      } catch (error) {
        console.error("Error in fetchResumePreview:", error);
        toast.error(
          error?.response?.data?.message || "Unable to load resume preview",
        );
        throw error;
      }
    },
    [],
  );

  const getResumePdf = useCallback(
    async (interviewReportId, regenerate = false) => {
      const toastId = toast.loading("Preparing your resume PDF...");
      try {
        const response = await generateResumePdf(interviewReportId, regenerate);

        const url = window.URL.createObjectURL(
          new Blob([response], { type: "application/pdf" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.setAttribute(
          "download",
          `resume_${interviewReportId}_${Date.now()}.pdf`,
        );
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 1000);
        toast.success("Resume downloaded successfully", { id: toastId });
        return response;
      } catch (error) {
        console.error("Error in getResumePdf:", error);
        toast.error("Unable to download resume", { id: toastId });
        throw error;
      }
    },
    [],
  );

  const handleDeleteReport = useCallback(
    async (interviewId) => {
      const toastId = toast.loading("Deleting report");
      try {
        await deleteInterviewReport(interviewId);
        setReports((prev) => prev.filter((item) => item._id !== interviewId));
        if (report?._id === interviewId) {
          setReport(null);
        }
        toast.success("Report deleted successfully", { id: toastId });
        return true;
      } catch (error) {
        console.error("Error in handleDeleteReport:", error);
        toast.error("Unable to delete report", { id: toastId });
        return false;
      }
    },
    [report?._id, setReport, setReports],
  );

  const beginMockSession = useCallback(
    async ({ interviewId, roundType, maxTurns = 6 }) => {
      const toastId = toast.loading("Starting live mock interview...");
      try {
        const response = await startMockInterview({
          interviewId,
          roundType,
          maxTurns,
        });
        if (response?.interviewReport) {
          setReport(response.interviewReport);
        }
        toast.success("Mock interview session started!", { id: toastId });
        return response;
      } catch (error) {
        console.error("Error in beginMockSession:", error);
        toast.error(
          error?.response?.data?.message || "Unable to start mock interview",
          { id: toastId },
        );
        throw error;
      }
    },
    [setReport],
  );

  const sendMockReply = useCallback(
    async ({
      interviewId,
      sessionId,
      answer,
      codeSnippet = "",
      durationSeconds = 0,
    }) => {
      try {
        const response = await replyMockInterview({
          interviewId,
          sessionId,
          answer,
          codeSnippet,
          durationSeconds,
        });
        if (response?.interviewReport) {
          setReport(response.interviewReport);
        }
        return response;
      } catch (error) {
        console.error("Error in sendMockReply:", error);
        toast.error(
          error?.response?.data?.message ||
            "Unable to send mock interview reply",
        );
        throw error;
      }
    },
    [setReport],
  );

  const finishMockSession = useCallback(
    async ({ interviewId, sessionId, durationSeconds = 0 }) => {
      const toastId = toast.loading("Generating interview debrief...");
      try {
        const response = await endMockInterview({
          interviewId,
          sessionId,
          durationSeconds,
        });
        if (response?.interviewReport) {
          setReport(response.interviewReport);
        }
        toast.success("Mock interview debrief ready!", { id: toastId });
        return response;
      } catch (error) {
        console.error("Error in finishMockSession:", error);
        toast.error(
          error?.response?.data?.message ||
            "Unable to complete mock interview",
          { id: toastId },
        );
        throw error;
      }
    },
    [setReport],
  );

  return {
    loading,
    report,
    reports,
    parseResumePreviewText,
    generateReport,
    getAllReports,
    getReportById,
    evaluateQuestionAnswer,
    generateExtraQuestions,
    toggleTaskCompletion,
    fetchResumePreview,
    getResumePdf,
    handleDeleteReport,
    beginMockSession,
    sendMockReply,
    finishMockSession,
  };
};
