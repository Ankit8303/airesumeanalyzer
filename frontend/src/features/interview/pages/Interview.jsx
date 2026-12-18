import React, { useState, useEffect } from "react";
import {
  Code,
  MessageSquare,
  Map,
  FileSearch,
  ArrowLeft,
  Sparkles,
  Plus,
  Check,
  Target,
  AlertTriangle,
  ArrowRight,
  SlidersHorizontal,
  Bot,
  ShieldCheck,
  Info,
} from "lucide-react";
import { RiGeminiFill } from "react-icons/ri";
import { Link, useParams } from "react-router";
import "../style/interview.scss";
import { useInterview } from "../hooks/useInterview";
import {
  formatExperienceLevel,
  formatInterviewRound,
  getScoreClass,
  getVerdictClass,
} from "../constants/interviewConfig";
import QuestionCard from "../components/QuestionCard";
import ResumePreviewModal from "../components/ResumePreviewModal";
import MockInterviewTab from "../components/MockInterviewTab";

const getScoreVerdict = (score = 0) => {
  if (score >= 75) return "Strong match for this role";
  if (score >= 50) return "Moderate match — address key gaps";
  return "Needs improvement before applying";
};

const Interview = () => {
  const [activeTab, setActiveTab] = useState("technical");
  const [openTechIndex, setOpenTechIndex] = useState(0);
  const [openBehavIndex, setOpenBehavIndex] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState({});
  const [evaluatingKey, setEvaluatingKey] = useState(null);
  const [focusTopicByTab, setFocusTopicByTab] = useState({
    technical: "",
    behavioral: "",
  });
  const [generatingTab, setGeneratingTab] = useState(null);
  const [isResumeModalOpen, setIsResumeModalOpen] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const {
    report,
    getReportById,
    evaluateQuestionAnswer,
    generateExtraQuestions,
    toggleTaskCompletion,
    fetchResumePreview,
    getResumePdf,
    beginMockSession,
    sendMockReply,
    finishMockSession,
  } = useInterview();
  const { interviewId } = useParams();

  useEffect(() => {
    if (!interviewId) return undefined;
    if (report?._id === interviewId) {
      return undefined;
    }

    let cancelled = false;
    getReportById(interviewId).catch((err) => {
      if (!cancelled) {
        setFetchError(
          err?.response?.data?.message || "Unable to load interview report.",
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [interviewId, report?._id, getReportById, retryCount]);

  if (fetchError && report?._id !== interviewId) {
    return (
      <div className="interview-page interview-page--state">
        <div className="state-card">
          <h2>Could not load interview plan</h2>
          <p>{fetchError}</p>
          <div className="state-card__actions">
            <Link to="/" className="interview-home-link">
              <ArrowLeft size={16} />
              Back to Home
            </Link>
            <button
              type="button"
              className="btn-evaluate"
              onClick={() => {
                setFetchError(null);
                setRetryCount((c) => c + 1);
              }}
            >
              Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!report || report._id !== interviewId) {
    return (
      <div className="interview-page interview-page--state">
        <div className="state-card">
          <div className="resume-modal__spinner" aria-hidden="true" />
          <p>Loading your interview plan...</p>
        </div>
      </div>
    );
  }

  const technicalQuestions = Array.isArray(report.technicalQuestion)
    ? report.technicalQuestion
    : [];
  const behavioralQuestions = Array.isArray(report.behavioralQuestion)
    ? report.behavioralQuestion
    : [];
  const skillGaps = Array.isArray(report.skillGap) ? report.skillGap : [];
  const preparationPlan = Array.isArray(report.preprationPlan)
    ? report.preprationPlan
    : [];
  const matchedKeywords = Array.isArray(report.matchedKeywords)
    ? report.matchedKeywords
    : [];
  const missingKeywords = Array.isArray(report.missingKeywords)
    ? report.missingKeywords
    : [];
  const resumeImprovements = Array.isArray(report.resumeImprovements)
    ? report.resumeImprovements
    : [];
  const keywordVerification = report.keywordVerification || null;
  const verifiedTotalChecked = Number(keywordVerification?.totalChecked || 0);
  const movedToMatched = Number(keywordVerification?.movedToMatched || 0);
  const movedToMissing = Number(keywordVerification?.movedToMissing || 0);
  const droppedUnlisted = Number(keywordVerification?.droppedUnlisted || 0);
  const hasKeywordAutoCorrections =
    movedToMatched > 0 || movedToMissing > 0 || droppedUnlisted > 0;
  const mockSessions = Array.isArray(report.mockInterviews)
    ? report.mockInterviews
    : [];

  const completedMockSessions = mockSessions.filter(
    (session) => session?.status === "completed" && session?.debrief,
  );
  const latestCompletedMock = completedMockSessions.reduce((latest, curr) => {
    if (!latest) return curr;
    const latestTime = new Date(
      latest.completedAt || latest.updatedAt || latest.createdAt || 0,
    ).getTime();
    const currTime = new Date(
      curr.completedAt || curr.updatedAt || curr.createdAt || 0,
    ).getTime();
    return currTime >= latestTime ? curr : latest;
  }, null);

  // Computed readiness metrics
  const totalQuestions = technicalQuestions.length + behavioralQuestions.length;
  const evaluatedQuestions =
    technicalQuestions.filter(
      (q) => q.evaluation && typeof q.evaluation.score === "number",
    ).length +
    behavioralQuestions.filter(
      (q) => q.evaluation && typeof q.evaluation.score === "number",
    ).length;

  let totalRoadmapTasks = 0;
  let completedRoadmapTasks = 0;
  preparationPlan.forEach((plan) => {
    const tasks = Array.isArray(plan.tasks) ? plan.tasks : [];
    const completedSet = new Set(
      Array.isArray(plan.completedTaskIndices) ? plan.completedTaskIndices : [],
    );
    totalRoadmapTasks += tasks.length;
    tasks.forEach((_, idx) => {
      if (completedSet.has(idx)) {
        completedRoadmapTasks += 1;
      }
    });
  });

  const readinessDenominator = totalQuestions + totalRoadmapTasks;
  const readinessPct =
    readinessDenominator > 0
      ? Math.round(
          ((evaluatedQuestions + completedRoadmapTasks) /
            readinessDenominator) *
            100,
        )
      : 0;

  const matchScore = Number(report.matchScore || 0);
  const scoreClass = getScoreClass(matchScore);

  const handleEvaluateQuestion = async ({
    category,
    questionIndex,
    userAnswer,
  }) => {
    const key = `${category}:${questionIndex}`;
    setEvaluatingKey(key);
    try {
      await evaluateQuestionAnswer({
        interviewId,
        category,
        questionIndex,
        userAnswer,
      });
      const draftKey = `${report._id}:${category}:${questionIndex}`;
      setDraftAnswers((prev) => {
        if (!(draftKey in prev)) return prev;
        const next = { ...prev };
        delete next[draftKey];
        return next;
      });
    } catch {
      // Toast handled in useInterview
    } finally {
      setEvaluatingKey(null);
    }
  };

  const handleGenerateMore = async (category) => {
    if (generatingTab) return;
    const focusTopic = (focusTopicByTab[category] || "").trim();
    const prevLength =
      category === "technical"
        ? technicalQuestions.length
        : behavioralQuestions.length;

    setGeneratingTab(category);
    try {
      await generateExtraQuestions({
        interviewId,
        category,
        focusTopic,
        count: 3,
      });
      if (category === "technical") {
        setOpenTechIndex(prevLength);
      } else {
        setOpenBehavIndex(prevLength);
      }
    } catch {
      // Toast handled in useInterview
    } finally {
      setGeneratingTab(null);
    }
  };

  const renderQuestionsTab = (category) => {
    const isTechnical = category === "technical";
    const questions = isTechnical ? technicalQuestions : behavioralQuestions;
    const openIndex = isTechnical ? openTechIndex : openBehavIndex;
    const setOpenIndex = isTechnical ? setOpenTechIndex : setOpenBehavIndex;
    const currentFocusTopic = focusTopicByTab[category] || "";
    const isGeneratingThisTab = generatingTab === category;

    return (
      <section>
        <header className="content-header">
          <div>
            <h2>
              {isTechnical ? "Technical Questions" : "Behavioral Questions"}
            </h2>
            {report.title && (
              <p className="content-header__subtitle">{report.title}</p>
            )}
          </div>
          <span className="content-header__count">
            {questions.length} Items
          </span>
        </header>

        {/* Generate More Questions Bar */}
        <div className="generate-more-bar">
          <div className="generate-more-bar__top">
            <div className="generate-more-bar__input-wrap">
              <input
                type="text"
                className="generate-more-bar__input"
                value={currentFocusTopic}
                onChange={(e) =>
                  setFocusTopicByTab((prev) => ({
                    ...prev,
                    [category]: e.target.value,
                  }))
                }
                placeholder="Optional focus topic (e.g., System Design, React Hooks, Conflict Resolution)..."
              />
            </div>
            <button
              type="button"
              className="btn-generate-more"
              onClick={() => handleGenerateMore(category)}
              disabled={isGeneratingThisTab}
            >
              {isGeneratingThisTab ? (
                <Sparkles size={15} className="spin" />
              ) : (
                <Plus size={15} />
              )}
              <span>
                {isGeneratingThisTab
                  ? "Generating..."
                  : "Generate 3 More Questions"}
              </span>
            </button>
          </div>

          {skillGaps.length > 0 && (
            <div className="generate-more-bar__chips">
              <span className="chips-label">Quick focus:</span>
              {skillGaps.map((gap, idx) => {
                const isSelected = currentFocusTopic === gap.skill;
                return (
                  <button
                    key={idx}
                    type="button"
                    className={`topic-chip ${isSelected ? "topic-chip--active" : ""}`}
                    onClick={() =>
                      setFocusTopicByTab((prev) => ({
                        ...prev,
                        [category]: isSelected ? "" : gap.skill,
                      }))
                    }
                  >
                    {gap.skill}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="q-list">
          {questions.map((item, index) => {
            const draftKey = `${report._id}:${category}:${index}`;
            const currentDraft =
              draftKey in draftAnswers
                ? draftAnswers[draftKey]
                : item.userAnswer || "";

            return (
              <QuestionCard
                key={`${category}-${index}`}
                item={item}
                index={index}
                category={category}
                isOpen={openIndex === index}
                onToggleOpen={() => setOpenIndex(openIndex === index ? null : index)}
                draftAnswer={currentDraft}
                onDraftChange={(updater) =>
                  setDraftAnswers((prev) => {
                    const base =
                      draftKey in prev ? prev[draftKey] : item.userAnswer || "";
                    return {
                      ...prev,
                      [draftKey]: updater(base),
                    };
                  })
                }
                onEvaluate={handleEvaluateQuestion}
                isEvaluating={evaluatingKey === `${category}:${index}`}
              />
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="interview-page">
      <div className="interview-layout">
        {/* --- LEFT NAVIGATION --- */}
        <nav className="interview-nav">
          <div>
            <Link to="/" className="interview-home-link">
              <ArrowLeft size={15} />
              <span>Back to Home</span>
            </Link>
            <div className="interview-nav__label">Sections</div>

            <button
              type="button"
              className={`interview-nav__item ${activeTab === "technical" ? "interview-nav__item--active" : ""}`}
              onClick={() => setActiveTab("technical")}
            >
              <span className="interview-nav__icon">
                <Code size={17} />
              </span>
              <span className="interview-nav__text">Technical Questions</span>
              <span className="interview-nav__badge">
                {technicalQuestions.length}
              </span>
            </button>

            <button
              type="button"
              className={`interview-nav__item ${activeTab === "behavioral" ? "interview-nav__item--active" : ""}`}
              onClick={() => setActiveTab("behavioral")}
            >
              <span className="interview-nav__icon">
                <MessageSquare size={17} />
              </span>
              <span className="interview-nav__text">Behavioral Questions</span>
              <span className="interview-nav__badge">
                {behavioralQuestions.length}
              </span>
            </button>

            <button
              type="button"
              className={`interview-nav__item ${activeTab === "mock" ? "interview-nav__item--active" : ""}`}
              onClick={() => setActiveTab("mock")}
            >
              <span className="interview-nav__icon">
                <Bot size={17} />
              </span>
              <span className="interview-nav__text">Mock Interview</span>
              <span className="interview-nav__badge">
                {mockSessions.length}
              </span>
            </button>

            <button
              type="button"
              className={`interview-nav__item ${activeTab === "ats" ? "interview-nav__item--active" : ""}`}
              onClick={() => setActiveTab("ats")}
            >
              <span className="interview-nav__icon">
                <FileSearch size={17} />
              </span>
              <span className="interview-nav__text">ATS & Resume Gaps</span>
              <span className="interview-nav__badge">{skillGaps.length}</span>
            </button>

            <button
              type="button"
              className={`interview-nav__item ${activeTab === "roadmap" ? "interview-nav__item--active" : ""}`}
              onClick={() => setActiveTab("roadmap")}
            >
              <span className="interview-nav__icon">
                <Map size={17} />
              </span>
              <span className="interview-nav__text">Preparation Road Map</span>
              <span className="interview-nav__badge">
                {completedRoadmapTasks}/{totalRoadmapTasks}
              </span>
            </button>
          </div>

          <button
            type="button"
            className="gemini-btn"
            onClick={() => setIsResumeModalOpen(true)}
          >
            <RiGeminiFill className="gemini-icon" size={24} />
            <span>Preview & Download Resume</span>
          </button>
        </nav>

        <div className="interview-divider" />

        {/* --- CENTER CONTENT --- */}
        <main className="interview-content">
          {activeTab === "technical" && renderQuestionsTab("technical")}
          {activeTab === "behavioral" && renderQuestionsTab("behavioral")}
          {activeTab === "mock" && (
            <MockInterviewTab
              report={report}
              interviewId={interviewId}
              onBeginMockSession={beginMockSession}
              onSendMockReply={sendMockReply}
              onFinishMockSession={finishMockSession}
            />
          )}

          {/* ATS & RESUME GAPS TAB */}
          {activeTab === "ats" && (
            <section className="ats-section">
              <header className="content-header">
                <div>
                  <h2>ATS & Resume Gaps</h2>
                  {report.title && (
                    <p className="content-header__subtitle">{report.title}</p>
                  )}
                </div>
                <span className="content-header__count">
                  {matchScore}% Match
                </span>
              </header>

              {/* Match Score & Score Reasoning Card */}
              <div className="ats-card ats-reasoning-card">
                <div className="ats-reasoning-card__top">
                  <div>
                    <span className="ats-card__eyebrow">
                      AI Score Reasoning
                    </span>
                    <h3 className={`ats-verdict ${scoreClass}`}>
                      {getScoreVerdict(matchScore)}
                    </h3>
                  </div>
                  <div className={`ats-score-pill ${scoreClass}`}>
                    {matchScore}%
                  </div>
                </div>
                <p className="ats-reasoning-card__text">
                  {report.scoreReasoning ||
                    "Your profile was evaluated against the role requirements, core skills, and experience alignment."}
                </p>
              </div>

              {/* Verified Grounding Banner */}
              <div className="ats-verified-banner">
                <div className="ats-verified-banner__icon" aria-hidden="true">
                  <ShieldCheck size={17} />
                </div>
                <div className="ats-verified-banner__body">
                  <div className="ats-verified-banner__header">
                    <span className="ats-verified-banner__title">
                      Verified Grounding
                    </span>
                    {verifiedTotalChecked > 0 && (
                      <span className="ats-verified-banner__count">
                        {verifiedTotalChecked} keywords checked
                      </span>
                    )}
                  </div>
                  <p className="ats-verified-banner__text">
                    {verifiedTotalChecked > 0
                      ? `${verifiedTotalChecked} keywords were deterministically cross-checked against your resume/profile and target job description.`
                      : "Keywords were deterministically cross-checked against your resume/profile and target job description."}
                  </p>
                  {hasKeywordAutoCorrections && (
                    <p className="ats-verified-banner__corrections">
                      Auto-corrected: {movedToMatched} matched, {movedToMissing}{" "}
                      missing, {droppedUnlisted} unlisted dropped
                    </p>
                  )}
                </div>
              </div>

              {/* Matched vs Missing Keywords */}
              <div className="ats-keywords-grid">
                <div className="ats-card">
                  <div className="ats-card__header">
                    <Check size={16} className="icon-green" />
                    <h4>Matched Keywords ({matchedKeywords.length})</h4>
                  </div>
                  {matchedKeywords.length > 0 ? (
                    <div className="keyword-list">
                      {matchedKeywords.map((kw, idx) => (
                        <span
                          key={idx}
                          className="keyword-tag keyword-tag--matched"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="ats-empty">No matched keywords recorded.</p>
                  )}
                </div>

                <div className="ats-card">
                  <div className="ats-card__header">
                    <AlertTriangle size={16} className="icon-amber" />
                    <h4>Missing Keywords ({missingKeywords.length})</h4>
                  </div>
                  {missingKeywords.length > 0 ? (
                    <div className="keyword-list">
                      {missingKeywords.map((kw, idx) => (
                        <span
                          key={idx}
                          className="keyword-tag keyword-tag--missing"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="ats-empty">
                      No critical missing keywords detected.
                    </p>
                  )}
                </div>
              </div>

              {/* Skill Gap Action Plan */}
              <div className="ats-block">
                <div className="ats-block__title">
                  <Target size={16} />
                  <h3>Skill Gap Action Plan</h3>
                </div>
                {skillGaps.length > 0 ? (
                  <div className="gap-action-list">
                    {skillGaps.map((gap, idx) => (
                      <div className="ats-card gap-action-card" key={idx}>
                        <div className="gap-action-card__top">
                          <h4>{gap.skill}</h4>
                          <span
                            className={`skill-tag skill-tag--${gap.severity}`}
                          >
                            {gap.severity} priority
                          </span>
                        </div>
                        {gap.reason && (
                          <p className="gap-action-card__reason">
                            <strong>Why it matters:</strong> {gap.reason}
                          </p>
                        )}
                        {gap.actionStep && (
                          <p className="gap-action-card__step">
                            <strong>Action step:</strong> {gap.actionStep}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="ats-empty">No skill gaps identified.</p>
                )}
              </div>

              {/* Resume Bullet Rewrite Suggestions */}
              <div className="ats-block">
                <div className="ats-block__title">
                  <Sparkles size={16} />
                  <h3>Resume Bullet Rewrite Suggestions</h3>
                </div>
                <p className="ats-grounding-note">
                  <Info size={14} aria-hidden="true" />
                  <span>
                    <code>[Add metric]</code> placeholders mark unprovided
                    metrics so no experience or numbers are fabricated.
                  </span>
                </p>
                {resumeImprovements.length > 0 ? (
                  <div className="rewrite-list">
                    {resumeImprovements.map((item, idx) => (
                      <div className="ats-card rewrite-card" key={idx}>
                        <span className="rewrite-card__section">
                          {item.section || "Resume Section"}
                        </span>

                        <div className="rewrite-card__compare">
                          <div className="rewrite-box rewrite-box--original">
                            <span className="rewrite-box__label">Original</span>
                            <p>{item.original}</p>
                          </div>
                          <div className="rewrite-arrow" aria-hidden="true">
                            <ArrowRight size={16} />
                          </div>
                          <div className="rewrite-box rewrite-box--improved">
                            <span className="rewrite-box__label">Improved</span>
                            <p>{item.improved}</p>
                          </div>
                        </div>

                        {item.reason && (
                          <p className="rewrite-card__reason">
                            <strong>Impact:</strong> {item.reason}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="ats-empty">
                    No bullet rewrite suggestions available for this report.
                  </p>
                )}
              </div>
            </section>
          )}

          {/* ROADMAP TAB */}
          {activeTab === "roadmap" && (
            <section>
              <header className="content-header">
                <div>
                  <h2>Preparation Road Map</h2>
                  <p className="content-header__subtitle">
                    {completedRoadmapTasks} of {totalRoadmapTasks} tasks
                    completed
                  </p>
                </div>
                <span className="content-header__count">
                  {preparationPlan.length} Days Plan
                </span>
              </header>

              <div className="roadmap-list">
                {preparationPlan.map((plan, dayIndex) => {
                  const tasks = Array.isArray(plan.tasks) ? plan.tasks : [];
                  const completedIndices = Array.isArray(
                    plan.completedTaskIndices,
                  )
                    ? plan.completedTaskIndices
                    : [];
                  const completedCount = tasks.filter((_, i) =>
                    completedIndices.includes(i),
                  ).length;

                  return (
                    <div className="roadmap-day" key={dayIndex}>
                      <div className="roadmap-day__header">
                        <span className="roadmap-day__badge">{plan.day}</span>
                        <h4 className="roadmap-day__focus">{plan.focus}</h4>
                        <span className="roadmap-day__progress">
                          {completedCount}/{tasks.length} completed
                        </span>
                      </div>
                      <ul className="roadmap-day__tasks">
                        {tasks.map((task, taskIndex) => {
                          const isChecked =
                            completedIndices.includes(taskIndex);
                          return (
                            <li
                              key={taskIndex}
                              className={isChecked ? "roadmap-task--done" : ""}
                            >
                              <label className="roadmap-task-label">
                                <input
                                  type="checkbox"
                                  className="roadmap-task-checkbox"
                                  checked={isChecked}
                                  onChange={() =>
                                    toggleTaskCompletion({
                                      interviewId,
                                      dayIndex,
                                      taskIndex,
                                      completed: !isChecked,
                                    }).catch(() => {})
                                  }
                                />
                                <span>{task}</span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </main>

        <div className="interview-divider" />

        {/* --- RIGHT SIDEBAR --- */}
        <aside className="interview-sidebar">
          <div className="match-score">
            <h4 className="match-score__label">Match Score</h4>
            <div className={`match-score__ring ${scoreClass}`}>
              <span className="match-score__value">{matchScore}</span>
              <span className="match-score__pct">%</span>
            </div>
            <p className={`match-score__sub ${scoreClass}`}>
              {getScoreVerdict(matchScore)}
            </p>
          </div>

          <div className="sidebar-divider" />

          {/* Interview Readiness Progress */}
          <div className="readiness-box">
            <div className="readiness-box__header">
              <h4 className="readiness-box__label">Interview Readiness</h4>
              <span className="readiness-box__pct">{readinessPct}%</span>
            </div>
            <div
              className="readiness-bar"
              role="progressbar"
              aria-valuenow={readinessPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="readiness-bar__fill"
                style={{ width: `${readinessPct}%` }}
              />
            </div>
            <p className="readiness-box__meta">
              {evaluatedQuestions}/{totalQuestions} evaluated •{" "}
              {completedRoadmapTasks}/{totalRoadmapTasks} tasks done
            </p>
            {latestCompletedMock && (
              <div
                className={`readiness-mock-verdict ${getVerdictClass(latestCompletedMock.debrief.verdict)}`}
              >
                <span className="readiness-mock-verdict__label">
                  Latest Mock:
                </span>
                <span className="readiness-mock-verdict__value">
                  {latestCompletedMock.debrief.verdict || "Completed"}
                  {typeof (
                    latestCompletedMock.debrief.overallScore ??
                    latestCompletedMock.debrief.score
                  ) === "number"
                    ? ` (${Math.round(
                        latestCompletedMock.debrief.overallScore ??
                          latestCompletedMock.debrief.score,
                      )}%)`
                    : ""}
                </span>
              </div>
            )}
          </div>

          <div className="sidebar-divider" />

          {/* Target Config Badge */}
          <div className="target-badge-box">
            <h4 className="target-badge-box__label">
              <SlidersHorizontal size={13} /> Target Config
            </h4>
            <div className="target-badge-box__pills">
              <span className="target-pill">
                {formatExperienceLevel(report.experienceLevel || "mid")}
              </span>
              <span className="target-pill target-pill--round">
                {formatInterviewRound(report.interviewRound || "full_loop")}
              </span>
            </div>
          </div>

          <div className="sidebar-divider" />

          <div className="skill-gaps">
            <h4 className="skill-gaps__label">Skill Gaps Focus</h4>
            <div className="skill-gaps__list">
              {skillGaps.map((gap, index) => (
                <span
                  key={index}
                  className={`skill-tag skill-tag--${gap.severity}`}
                >
                  {gap.skill}
                </span>
              ))}
            </div>
          </div>
        </aside>
      </div>

      <ResumePreviewModal
        key={interviewId}
        isOpen={isResumeModalOpen}
        onClose={() => setIsResumeModalOpen(false)}
        interviewId={interviewId}
        fetchResumePreview={fetchResumePreview}
        getResumePdf={getResumePdf}
      />
    </div>
  );
};

export default Interview;
