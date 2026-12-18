import React, { useEffect, useRef, useState } from "react";
import {
  Briefcase,
  User,
  UploadCloud,
  Info,
  Sparkles,
  CheckCircle2,
  FileText,
  Eye,
  MoreHorizontal,
  SlidersHorizontal,
  AlertTriangle,
  Loader2,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import toast from "react-hot-toast";
import "../style/home.scss";
import { useInterview } from "../hooks/useInterview";
import { useNavigate } from "react-router-dom";
import {
  EXPERIENCE_LEVELS,
  INTERVIEW_ROUNDS,
  formatExperienceLevel,
  formatInterviewRound,
  getScoreClass,
} from "../constants/interviewConfig";

const MAX_RESUME_BYTES = 3 * 1024 * 1024;

const Home = () => {
  const {
    loading,
    parseResumePreviewText,
    generateReport,
    reports,
    getAllReports,
    handleDeleteReport,
  } = useInterview();

  const [jobDescription, setJobDescription] = useState("");
  const [selfDescription, setSelfDescription] = useState("");
  const [selectedResumeFile, setSelectedResumeFile] = useState(null);
  const [resumePreviewUrl, setResumePreviewUrl] = useState("");
  const [extractedResumeText, setExtractedResumeText] = useState("");
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [pdfExtractError, setPdfExtractError] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("mid");
  const [interviewRound, setInterviewRound] = useState("full_loop");
  const [openMenuId, setOpenMenuId] = useState(null);
  const resumeInputRef = useRef();
  const previewUrlRef = useRef("");
  const extractRequestIdRef = useRef(0);
  const navigate = useNavigate();

  useEffect(() => {
    getAllReports().catch(() => {});
  }, [getAllReports]);

  useEffect(() => {
    previewUrlRef.current = resumePreviewUrl;
  }, [resumePreviewUrl]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  const resetResumeState = () => {
    extractRequestIdRef.current += 1;
    setSelectedResumeFile(null);
    setResumePreviewUrl((prevUrl) => {
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
      }
      return "";
    });
    setExtractedResumeText("");
    setPdfExtractError("");
    setIsExtractingPdf(false);
    if (resumeInputRef.current) {
      resumeInputRef.current.value = "";
    }
  };

  const handleRemoveResume = (e) => {
    e?.stopPropagation();
    resetResumeState();
  };

  const handleResumeChange = async (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      resetResumeState();
      return;
    }

    if (file.size > MAX_RESUME_BYTES) {
      resetResumeState();
      toast.error("Resume file must be 3MB or smaller.");
      return;
    }

    const requestId = ++extractRequestIdRef.current;
    setSelectedResumeFile(file);
    setResumePreviewUrl((prevUrl) => {
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
      }
      return URL.createObjectURL(file);
    });
    setExtractedResumeText("");
    setPdfExtractError("");
    setIsExtractingPdf(true);

    try {
      const text = await parseResumePreviewText(file);
      if (extractRequestIdRef.current !== requestId) return;
      setExtractedResumeText(text);
      setPdfExtractError("");
    } catch (error) {
      if (extractRequestIdRef.current !== requestId) return;
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "Unable to read text from this PDF. Please upload a text-based PDF or provide a Quick Self-Description.";
      setSelectedResumeFile(null);
      setResumePreviewUrl((prevUrl) => {
        if (prevUrl) {
          URL.revokeObjectURL(prevUrl);
        }
        return "";
      });
      setExtractedResumeText("");
      setPdfExtractError(message);
      if (resumeInputRef.current) {
        resumeInputRef.current.value = "";
      }
      toast.error(message);
    } finally {
      if (extractRequestIdRef.current === requestId) {
        setIsExtractingPdf(false);
      }
    }
  };

  const handleResumeZoneClick = () => {
    resumeInputRef.current?.click();
  };

  const handleResumeZoneKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      resumeInputRef.current?.click();
    }
  };

  const handleGenerateReport = async () => {
    if (!jobDescription.trim()) {
      toast.error("Please paste the target job description.");
      return;
    }

    if (isExtractingPdf) {
      toast.error("Please wait while we finish reading your PDF.");
      return;
    }

    if (!selectedResumeFile && !selfDescription.trim()) {
      toast.error(
        "Please upload a resume PDF or provide a quick self-description.",
      );
      return;
    }

    if (selectedResumeFile && selectedResumeFile.size > MAX_RESUME_BYTES) {
      toast.error("Resume file must be 3MB or smaller.");
      return;
    }

    if (
      selectedResumeFile &&
      !extractedResumeText.trim() &&
      !selfDescription.trim()
    ) {
      toast.error(
        "Please ensure your extracted resume text is non-empty or add a quick self-description.",
      );
      return;
    }

    try {
      const data = await generateReport({
        jobDescription: jobDescription.trim(),
        selfDescription: selfDescription.trim(),
        resumeFile: selectedResumeFile,
        extractedResumeText: extractedResumeText.trim(),
        experienceLevel,
        interviewRound,
      });
      if (data?._id) {
        navigate(`/interview/${data._id}`);
      }
    } catch {
      // Error toast is shown by useInterview
    }
  };

  const handleDeleteClick = async (e, interviewId) => {
    e.stopPropagation();
    const isDeleted = await handleDeleteReport(interviewId);
    if (isDeleted) {
      setOpenMenuId(null);
    }
  };

  if (loading) {
    return (
      <main
        className="loading-screen"
        style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <svg width="44" height="44" viewBox="0 0 50 50" aria-hidden="true">
            <circle
              cx="25"
              cy="25"
              r="20"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="5"
            />
            <circle
              cx="25"
              cy="25"
              r="20"
              fill="none"
              stroke="#ec4899"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="32 120"
            >
              <animateTransform
                attributeName="transform"
                type="rotate"
                from="0 25 25"
                to="360 25 25"
                dur="0.8s"
                repeatCount="indefinite"
              />
            </circle>
          </svg>
          <p style={{ margin: 0, color: "#cbd5e1" }}>
            Loading your interview plan...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="home-container">
      {/* Header Section */}
      <header className="home-header">
        <h1>
          Create Your Custom{" "}
          <span className="highlight-text">Interview Plan</span>
        </h1>
        <p>
          Let our AI analyze the job requirements and your unique profile to
          build a winning strategy.
        </p>
      </header>

      {/* Main Content Card */}
      <div className="main-card">
        <div className="card-columns">
          {/* Left Column - Target Job Description */}
          <section className="left-col">
            <div className="section-header">
              <div className="title-wrap">
                <Briefcase size={18} className="icon-pink" />
                <h2>Target Job Description</h2>
              </div>
              <span className="badge-required">Required</span>
            </div>

            <div className="textarea-wrapper">
              <textarea
                name="jobDescription"
                id="jobDescription"
                placeholder="Paste the full job description here...&#10;e.g., 'Senior Frontend Engineer at Google requires proficiency in React, TypeScript, and large-scale system design...'"
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                maxLength={5000}
              ></textarea>
              <span className="char-count">
                {jobDescription.length} / 5000 chars
              </span>
            </div>
          </section>

          {/* Right Column - Your Profile */}
          <section className="right-col">
            <div className="section-header">
              <div className="title-wrap">
                <User size={18} className="icon-pink" />
                <h2>Your Profile</h2>
              </div>
            </div>

            {/* Upload Resume Section */}
            <div className="upload-group">
              <label htmlFor="resume">
                Upload Resume{" "}
                <span className="best-results">(Best Results)</span>
              </label>
              <div
                className={`drag-drop-zone ${
                  isExtractingPdf
                    ? "drag-drop-zone--extracting"
                    : selectedResumeFile
                      ? "drag-drop-zone--uploaded"
                      : ""
                }`}
                onClick={handleResumeZoneClick}
                onKeyDown={handleResumeZoneKeyDown}
                role="button"
                tabIndex={0}
                aria-label="Upload resume PDF"
              >
                {isExtractingPdf ? (
                  <Loader2
                    size={28}
                    className="upload-icon upload-icon--loading"
                  />
                ) : selectedResumeFile ? (
                  <CheckCircle2
                    size={28}
                    className="upload-icon upload-icon--success"
                  />
                ) : (
                  <UploadCloud size={28} className="upload-icon" />
                )}
                <p className="main-text">
                  {isExtractingPdf
                    ? "Extracting & verifying PDF text..."
                    : selectedResumeFile
                      ? "Resume uploaded successfully"
                      : "Click to upload or drag & drop"}
                </p>
                <p className="sub-text">
                  {isExtractingPdf
                    ? "Checking that your PDF contains selectable text."
                    : selectedResumeFile
                      ? "Review the extracted text below before generating."
                      : "PDF only (Max 3MB)"}
                </p>
                {selectedResumeFile && (
                  <div className="uploaded-file-details">
                    <div className="uploaded-file-meta">
                      <FileText size={18} />
                      <div>
                        <p className="file-name">{selectedResumeFile.name}</p>
                        <span className="file-size">
                          {(selectedResumeFile.size / (1024 * 1024)).toFixed(2)}{" "}
                          MB
                        </span>
                      </div>
                    </div>
                    <div className="uploaded-file-actions">
                      {resumePreviewUrl && (
                        <a
                          className="preview-link"
                          href={resumePreviewUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Eye size={14} />
                          View resume
                        </a>
                      )}
                      <button
                        type="button"
                        className="remove-pdf-btn"
                        onClick={handleRemoveResume}
                      >
                        <Trash2 size={14} />
                        Remove PDF
                      </button>
                    </div>
                  </div>
                )}
                <input
                  type="file"
                  id="resume"
                  name="resume"
                  accept=".pdf"
                  ref={resumeInputRef}
                  onChange={handleResumeChange}
                />
              </div>

              {pdfExtractError && (
                <div className="pdf-warning-banner" role="alert">
                  <AlertTriangle size={16} className="warning-icon" />
                  <div className="pdf-warning-banner__content">
                    <strong>Unreadable or Scanned PDF</strong>
                    <p>{pdfExtractError}</p>
                  </div>
                </div>
              )}

              {selectedResumeFile && !isExtractingPdf && !pdfExtractError && (
                <div className="extracted-resume-panel">
                  <div className="extracted-resume-panel__header">
                    <div className="extracted-resume-panel__title-wrap">
                      <label htmlFor="extractedResumeText">
                        Extracted Resume Text (Review / Edit)
                      </label>
                      <span className="verified-pdf-badge">
                        <ShieldCheck size={13} />
                        Readable PDF verified
                      </span>
                    </div>
                    <span className="extracted-char-count">
                      {extractedResumeText.length} chars
                    </span>
                  </div>
                  <p className="extracted-resume-panel__hint">
                    Verify the parser didn&apos;t scramble or miss any details.
                    Edits here are sent directly with your submission.
                  </p>
                  <textarea
                    id="extractedResumeText"
                    name="extractedResumeText"
                    className="extracted-resume-panel__textarea"
                    value={extractedResumeText}
                    onChange={(e) => setExtractedResumeText(e.target.value)}
                    placeholder="Extracted resume text..."
                  />
                </div>
              )}
            </div>

            <div className="divider">
              <span>OR</span>
            </div>

            {/* Self Description Section */}
            <div className="self-desc-group">
              <label htmlFor="selfDescription">Quick Self-Description</label>
              <textarea
                value={selfDescription}
                onChange={(e) => setSelfDescription(e.target.value)}
                name="selfDescription"
                id="selfDescription"
                placeholder="Briefly describe your experience, key skills, and years of experience if you don't have a resume handy..."
              ></textarea>
            </div>

            {/* Info Alert */}
            <div className="info-alert">
              <Info size={16} className="info-icon" />
              <p>
                Either a <strong>Resume</strong> or a{" "}
                <strong>Self Description</strong> is required to generate a
                personalized plan.
              </p>
            </div>
          </section>
        </div>

        {/* Target Interview Configuration */}
        <section
          className="target-config"
          aria-label="Interview target configuration"
        >
          <div className="target-config__header">
            <SlidersHorizontal size={16} className="icon-pink" />
            <span>Customize Focus</span>
          </div>

          <div className="target-config__grid">
            <div className="config-group">
              <span className="config-group__label" id="exp-level-label">
                Experience Level
              </span>
              <div
                className="config-options"
                role="group"
                aria-labelledby="exp-level-label"
              >
                {EXPERIENCE_LEVELS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`config-pill ${experienceLevel === option.value ? "config-pill--active" : ""}`}
                    onClick={() => setExperienceLevel(option.value)}
                    aria-pressed={experienceLevel === option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="config-group">
              <span className="config-group__label" id="round-type-label">
                Interview Round
              </span>
              <div
                className="config-options"
                role="group"
                aria-labelledby="round-type-label"
              >
                {INTERVIEW_ROUNDS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={`config-pill ${interviewRound === option.value ? "config-pill--active" : ""}`}
                    onClick={() => setInterviewRound(option.value)}
                    aria-pressed={interviewRound === option.value}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Action Footer inside card */}
        <div className="card-footer">
          <span className="time-estimate">
            AI-Powered Strategy Generation • Approx 30s
          </span>
          <button
            type="button"
            className="generate-button"
            onClick={handleGenerateReport}
            disabled={loading || isExtractingPdf}
          >
            <Sparkles size={18} />
            Generate My Interview Strategy
          </button>
        </div>
      </div>

      {/* Recent Reports List */}
      {reports.length > 0 && (
        <section className="recent-reports">
          <h2>Your Recent Interview Plans</h2>
          <ul className="reports-list">
            {reports.map((report) => (
              <li
                key={report._id}
                className="report-item"
                onClick={() => navigate(`/interview/${report._id}`)}
              >
                <div className="report-item__top">
                  <h3>{report.title || "Untitled Position"}</h3>
                  <div className="report-actions">
                    <button
                      type="button"
                      className="report-menu-btn"
                      aria-label="Report actions"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuId(
                          openMenuId === report._id ? null : report._id,
                        );
                      }}
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {openMenuId === report._id && (
                      <button
                        type="button"
                        className="report-delete-btn"
                        onClick={(e) => handleDeleteClick(e, report._id)}
                      >
                        Delete report
                      </button>
                    )}
                  </div>
                </div>
                {(report.experienceLevel || report.interviewRound) && (
                  <div className="report-pills">
                    {report.experienceLevel && (
                      <span className="report-pill">
                        {formatExperienceLevel(report.experienceLevel)}
                      </span>
                    )}
                    {report.interviewRound && (
                      <span className="report-pill report-pill--round">
                        {formatInterviewRound(report.interviewRound)}
                      </span>
                    )}
                  </div>
                )}
                <p className="report-meta">
                  Generated On {new Date(report.createdAt).toLocaleDateString()}
                </p>
                <p
                  className={`match-score ${getScoreClass(report.matchScore || 0)}`}
                >
                  Match Score: {report.matchScore || 0}%
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Bottom Links */}
      <footer className="bottom-links">
        <a href="#privacy">Privacy Policy</a>
        <a href="#terms">Terms of Service</a>
        <a href="#help">Help Center</a>
      </footer>
    </main>
  );
};

export default Home;
