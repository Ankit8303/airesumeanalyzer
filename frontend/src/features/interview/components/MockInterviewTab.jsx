import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Code2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  Clock,
  Flag,
  CheckCircle2,
  AlertCircle,
  Compass,
  User,
  Loader2,
  Plus,
} from "lucide-react";
import toast from "react-hot-toast";
import {
  INTERVIEW_ROUNDS,
  formatDuration,
  formatInterviewRound,
  getVerdictClass,
} from "../constants/interviewConfig";
import { useSpeechDictation } from "../hooks/useSpeechDictation";

const TURN_OPTIONS = [5, 6, 7];

const getSessionId = (session, index = 0) =>
  session?._id || session?.id || `session-${index}`;

const isInterviewerRole = (role) =>
  role === "interviewer" || role === "assistant";

const formatShortDate = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
};

const clampScore = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.min(100, Math.max(0, Math.round(num)));
};

const extractRubricItems = (debrief) => {
  const source = debrief?.rubric || debrief?.scores || debrief || {};
  return [
    {
      label: "Technical Depth",
      value: clampScore(source.technicalDepth ?? source.technical_depth),
    },
    {
      label: "Problem Solving",
      value: clampScore(source.problemSolving ?? source.problem_solving),
    },
    {
      label: "Communication",
      value: clampScore(source.communication),
    },
    {
      label: "Role Fit",
      value: clampScore(source.roleFit ?? source.role_fit),
    },
  ];
};

const MockSessionWorkspace = ({
  session,
  sessionId,
  interviewId,
  voiceEnabled,
  onToggleVoice,
  onSendMockReply,
  onFinishMockSession,
  autoSpeakOpening,
}) => {
  const messages = useMemo(
    () => (Array.isArray(session?.messages) ? session.messages : []),
    [session?.messages],
  );
  const isInProgress = session?.status === "in_progress";
  const isCompleted = session?.status === "completed";

  const [answer, setAnswer] = useState("");
  const [codeSnippet, setCodeSnippet] = useState("");
  const [isScratchpadOpen, setIsScratchpadOpen] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(() =>
    Math.max(0, Math.floor(Number(session?.durationSeconds) || 0)),
  );

  const transcriptRef = useRef(null);
  const spokenMsgCountRef = useRef(autoSpeakOpening ? 0 : messages.length);

  const {
    isSpeechSupported: isSpeechInputSupported,
    isListening,
    toggleDictation,
    stopDictation,
  } = useSpeechDictation({
    onTranscript: (transcript) => {
      setAnswer((prev) =>
        prev && prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript,
      );
    },
  });
  const isSpeechSynthesisSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const candidateMessageCount = messages.filter(
    (msg) => !isInterviewerRole(msg.role),
  ).length;
  const canEndSession =
    isInProgress && candidateMessageCount >= 1 && !isReplying && !isEnding;

  useEffect(() => {
    if (!isInProgress) return undefined;
    const intervalId = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(intervalId);
  }, [isInProgress]);

  useEffect(() => {
    const container = transcriptRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages.length, isReplying, isEnding]);

  useEffect(() => {
    if (!isSpeechSynthesisSupported) return undefined;
    if (!voiceEnabled) {
      window.speechSynthesis.cancel();
      spokenMsgCountRef.current = messages.length;
      return undefined;
    }

    if (messages.length > spokenMsgCountRef.current) {
      const newMessages = messages.slice(spokenMsgCountRef.current);
      const interviewerMessages = newMessages.filter((msg) =>
        isInterviewerRole(msg.role),
      );
      const latest = interviewerMessages[interviewerMessages.length - 1];
      if (latest?.content) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(latest.content);
        utterance.rate = 1;
        window.speechSynthesis.speak(utterance);
      }
      spokenMsgCountRef.current = messages.length;
    }

    return undefined;
  }, [voiceEnabled, messages, isSpeechSynthesisSupported]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleVoiceClick = () => {
    if (!isSpeechSynthesisSupported) return;
    const nextEnabled = !voiceEnabled;
    if (!nextEnabled) {
      window.speechSynthesis.cancel();
      spokenMsgCountRef.current = messages.length;
    } else if (isInProgress) {
      const latestInterviewer = [...messages]
        .reverse()
        .find((msg) => isInterviewerRole(msg.role));
      if (latestInterviewer?.content) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(
          latestInterviewer.content,
        );
        utterance.rate = 1;
        window.speechSynthesis.speak(utterance);
      }
      spokenMsgCountRef.current = messages.length;
    }
    onToggleVoice(nextEnabled);
  };

  const handleSendReply = async () => {
    if (!isInProgress || isReplying || isEnding) return;
    const trimmedAnswer = answer.trim();
    const trimmedCode = codeSnippet.trim();

    if (!trimmedAnswer && !trimmedCode) {
      toast.error("Please enter your answer or code notes before sending.");
      return;
    }

    stopDictation();
    setIsReplying(true);
    try {
      await onSendMockReply({
        interviewId,
        sessionId,
        answer: trimmedAnswer || "See attached code / system notes.",
        codeSnippet: trimmedCode,
        durationSeconds: elapsedSeconds,
      });
      setAnswer("");
      setCodeSnippet("");
      setIsScratchpadOpen(false);
    } catch {
      // Toast handled in useInterview
    } finally {
      setIsReplying(false);
    }
  };

  const handleEndSession = async () => {
    if (!canEndSession) return;
    stopDictation();
    if (isSpeechSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setIsEnding(true);
    try {
      await onFinishMockSession({
        interviewId,
        sessionId,
        durationSeconds: elapsedSeconds,
      });
    } catch {
      // Toast handled in useInterview
    } finally {
      setIsEnding(false);
    }
  };

  const debrief = session?.debrief;
  const overallScore = clampScore(debrief?.overallScore ?? debrief?.score);
  const rubricItems = debrief ? extractRubricItems(debrief) : [];
  const strengths = Array.isArray(debrief?.strengths) ? debrief.strengths : [];
  const improvements = Array.isArray(
    debrief?.improvements || debrief?.areasForImprovement,
  )
    ? debrief?.improvements || debrief?.areasForImprovement
    : [];
  const nextSteps = Array.isArray(
    debrief?.nextSteps || debrief?.recommendedNextSteps,
  )
    ? debrief?.nextSteps || debrief?.recommendedNextSteps
    : [];

  return (
    <div className="mock-workspace">
      {/* Header Bar */}
      <div className="mock-workspace__header">
        <div className="mock-workspace__badges">
          <span
            className={`mock-badge ${isCompleted ? "mock-badge--completed" : "mock-badge--turn"}`}
          >
            {isCompleted
              ? "Completed"
              : `Turn ${session?.currentTurn || 1} of ${session?.maxTurns || 6}`}
          </span>
          <span className="mock-badge mock-badge--round">
            {formatInterviewRound(session?.roundType || "full_loop")}
          </span>
        </div>

        <div className="mock-workspace__controls">
          <div className="mock-timer" aria-label="Mock interview duration">
            <Clock size={14} />
            <span>
              {formatDuration(
                isInProgress
                  ? elapsedSeconds
                  : (session?.durationSeconds ?? elapsedSeconds),
              )}
            </span>
          </div>

          <button
            type="button"
            className={`mock-voice-btn ${voiceEnabled ? "mock-voice-btn--active" : ""}`}
            onClick={handleToggleVoiceClick}
            disabled={!isSpeechSynthesisSupported}
            title={
              !isSpeechSynthesisSupported
                ? "Speech synthesis is not supported in this browser"
                : voiceEnabled
                  ? "Mute AI interviewer voice"
                  : "Read AI interviewer messages aloud"
            }
            aria-label={
              voiceEnabled ? "Disable voice read-aloud" : "Enable voice read-aloud"
            }
          >
            {voiceEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{voiceEnabled ? "Voice On" : "Voice Off"}</span>
          </button>

          {isInProgress && (
            <button
              type="button"
              className="mock-end-btn"
              onClick={handleEndSession}
              disabled={!canEndSession}
              title={
                candidateMessageCount < 1
                  ? "Send at least 1 answer before ending for debrief"
                  : "End session and generate debrief scorecard"
              }
            >
              {isEnding ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <Flag size={14} />
              )}
              <span>{isEnding ? "Debriefing..." : "End & Debrief"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Chat Transcript */}
      <div className="mock-transcript" ref={transcriptRef}>
        {messages.map((msg, idx) => {
          const isInterviewer = isInterviewerRole(msg.role);
          const hasCode =
            typeof msg.codeSnippet === "string" &&
            msg.codeSnippet.trim().length > 0;

          return (
            <div
              key={msg._id || `${idx}-${msg.role}`}
              className={`mock-msg ${isInterviewer ? "mock-msg--interviewer" : "mock-msg--candidate"}`}
            >
              <div className="mock-msg__avatar" aria-hidden="true">
                {isInterviewer ? <Bot size={16} /> : <User size={16} />}
              </div>
              <div className="mock-msg__bubble">
                <div className="mock-msg__meta">
                  <span className="mock-msg__sender">
                    {isInterviewer ? "AI Interviewer" : "You"}
                  </span>
                  {isInterviewer && msg.focusArea && (
                    <span className="mock-msg__focus">{msg.focusArea}</span>
                  )}
                </div>
                <p className="mock-msg__text">{msg.content}</p>
                {hasCode && (
                  <pre className="mock-msg__code">
                    <code>{msg.codeSnippet}</code>
                  </pre>
                )}
              </div>
            </div>
          );
        })}

        {(isReplying || isEnding) && (
          <div className="mock-msg mock-msg--interviewer mock-msg--thinking">
            <div className="mock-msg__avatar" aria-hidden="true">
              <Bot size={16} />
            </div>
            <div className="mock-msg__bubble">
              <div className="mock-thinking">
                <Loader2 size={14} className="spin" />
                <span>Interviewer is thinking...</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      {isInProgress && (
        <div className="mock-composer">
          <textarea
            className="mock-composer__textarea"
            rows={4}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                handleSendReply();
              }
            }}
            placeholder="Type your response here... (Press Ctrl+Enter or Cmd+Enter to send)"
            disabled={isReplying || isEnding}
          />

          {isScratchpadOpen && (
            <div className="mock-scratchpad">
              <div className="mock-scratchpad__header">
                <span>
                  <Code2 size={13} /> Code & System Notes Scratchpad
                </span>
                <span className="mock-scratchpad__hint">
                  Attached to this turn (Code, SQL, API contracts, architecture)
                </span>
              </div>
              <textarea
                className="mock-scratchpad__textarea"
                rows={6}
                value={codeSnippet}
                onChange={(e) => setCodeSnippet(e.target.value)}
                placeholder="// Write pseudocode, SQL, JSON API contracts, or system design notes..."
                disabled={isReplying || isEnding}
              />
            </div>
          )}

          <div className="mock-composer__actions">
            <div className="mock-composer__left">
              {isSpeechInputSupported ? (
                <button
                  type="button"
                  className={`mic-btn ${isListening ? "mic-btn--active" : ""}`}
                  onClick={toggleDictation}
                  disabled={isReplying || isEnding}
                  title={
                    isListening ? "Stop voice dictation" : "Dictate answer"
                  }
                >
                  <Mic size={14} />
                  <span>{isListening ? "Listening..." : "Dictate"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="mic-btn mic-btn--disabled"
                  disabled
                  title="Voice dictation is not supported in this browser"
                >
                  <MicOff size={14} />
                  <span>Voice N/A</span>
                </button>
              )}

              <button
                type="button"
                className={`mock-scratchpad-btn ${isScratchpadOpen ? "mock-scratchpad-btn--active" : ""}`}
                onClick={() => setIsScratchpadOpen((prev) => !prev)}
                disabled={isReplying || isEnding}
              >
                <Code2 size={14} />
                <span>
                  {isScratchpadOpen
                    ? "Hide Code / System Notes"
                    : "Code / System Notes"}
                  {codeSnippet.trim() ? " •" : ""}
                </span>
              </button>
            </div>

            <button
              type="button"
              className="btn-evaluate mock-send-btn"
              onClick={handleSendReply}
              disabled={isReplying || isEnding}
            >
              {isReplying ? (
                <Loader2 size={15} className="spin" />
              ) : (
                <Send size={15} />
              )}
              <span>{isReplying ? "Sending..." : "Send Reply"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Completed Debrief Scorecard */}
      {isCompleted && debrief && (
        <div className="mock-debrief">
          <div className="mock-debrief__header">
            <div>
              <span className="mock-debrief__eyebrow">
                Final Interview Debrief
              </span>
              <div className="mock-debrief__verdict-row">
                <span
                  className={`mock-verdict-pill ${getVerdictClass(debrief.verdict)}`}
                >
                  {debrief.verdict || "Completed"}
                </span>
                <span className="mock-debrief__duration">
                  Duration: {formatDuration(session?.durationSeconds ?? elapsedSeconds)}
                </span>
              </div>
            </div>

            <div className="mock-debrief__score">
              <span className="mock-debrief__score-val">{overallScore}</span>
              <span className="mock-debrief__score-max">/ 100</span>
            </div>
          </div>

          <div className="mock-rubric-grid">
            {rubricItems.map((item) => (
              <div className="mock-rubric-item" key={item.label}>
                <div className="mock-rubric-item__top">
                  <span>{item.label}</span>
                  <span>{item.value}%</span>
                </div>
                <div
                  className="mock-rubric-bar"
                  role="progressbar"
                  aria-valuenow={item.value}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="mock-rubric-bar__fill"
                    style={{ width: `${item.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {debrief.summary && (
            <div className="mock-debrief__summary">
              <h5>Executive Summary</h5>
              <p>{debrief.summary}</p>
            </div>
          )}

          <div className="mock-debrief__lists">
            {strengths.length > 0 && (
              <div className="eval-panel__box eval-panel__box--strengths">
                <h5>
                  <CheckCircle2 size={14} /> Strengths
                </h5>
                <ul>
                  {strengths.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {improvements.length > 0 && (
              <div className="eval-panel__box eval-panel__box--missing">
                <h5>
                  <AlertCircle size={14} /> Areas to Improve
                </h5>
                <ul>
                  {improvements.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}

            {nextSteps.length > 0 && (
              <div className="eval-panel__box mock-debrief__next-steps">
                <h5>
                  <Compass size={14} /> Recommended Next Steps
                </h5>
                <ul>
                  {nextSteps.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const MockInterviewTab = ({
  report,
  interviewId,
  onBeginMockSession,
  onSendMockReply,
  onFinishMockSession,
}) => {
  const [roundType, setRoundType] = useState(
    () => report?.interviewRound || "full_loop",
  );
  const [maxTurns, setMaxTurns] = useState(6);
  const [isStarting, setIsStarting] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [justStartedSessionId, setJustStartedSessionId] = useState(null);
  const [voiceEnabled, setVoiceEnabled] = useState(false);

  const sessions = Array.isArray(report?.mockInterviews)
    ? report.mockInterviews
    : [];
  const newestSession =
    sessions.length > 0 ? sessions[sessions.length - 1] : null;
  const activeSession =
    sessions.find((s, idx) => getSessionId(s, idx) === selectedSessionId) ||
    newestSession;
  const activeSessionIndex = activeSession
    ? sessions.indexOf(activeSession)
    : -1;
  const activeSessionId = activeSession
    ? getSessionId(activeSession, activeSessionIndex)
    : null;

  const handleStartNewSession = async () => {
    if (isStarting) return;
    setIsStarting(true);
    try {
      const response = await onBeginMockSession({
        interviewId,
        roundType,
        maxTurns,
      });
      const updatedSessions = Array.isArray(
        response?.interviewReport?.mockInterviews,
      )
        ? response.interviewReport.mockInterviews
        : [];
      const createdId =
        response?.session?._id ||
        response?.sessionId ||
        (updatedSessions.length > 0
          ? getSessionId(
              updatedSessions[updatedSessions.length - 1],
              updatedSessions.length - 1,
            )
          : null);
      if (createdId) {
        setSelectedSessionId(createdId);
        setJustStartedSessionId(createdId);
      }
    } catch {
      // Toast handled in useInterview
    } finally {
      setIsStarting(false);
    }
  };

  return (
    <section className="mock-section">
      <header className="content-header">
        <div>
          <h2>Live AI Mock Interview</h2>
          {report?.title && (
            <p className="content-header__subtitle">{report.title}</p>
          )}
        </div>
        <span className="content-header__count">
          {sessions.length} {sessions.length === 1 ? "Session" : "Sessions"}
        </span>
      </header>

      {/* Launcher Bar */}
      <div className="mock-launcher">
        <div className="mock-launcher__fields">
          <label className="mock-field">
            <span>Round</span>
            <select
              value={roundType}
              onChange={(e) => setRoundType(e.target.value)}
              disabled={isStarting}
            >
              {INTERVIEW_ROUNDS.map((round) => (
                <option key={round.value} value={round.value}>
                  {round.label}
                </option>
              ))}
            </select>
          </label>

          <label className="mock-field">
            <span>Turns</span>
            <select
              value={maxTurns}
              onChange={(e) => setMaxTurns(Number(e.target.value))}
              disabled={isStarting}
            >
              {TURN_OPTIONS.map((count) => (
                <option key={count} value={count}>
                  {count} Turns
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          className="btn-evaluate mock-launcher__btn"
          onClick={handleStartNewSession}
          disabled={isStarting}
        >
          {isStarting ? (
            <Loader2 size={15} className="spin" />
          ) : (
            <Plus size={15} />
          )}
          <span>
            {isStarting ? "Starting..." : "Start New Mock Interview"}
          </span>
        </button>
      </div>

      {/* Session Switcher */}
      {sessions.length > 0 && (
        <div className="mock-sessions-bar" role="tablist" aria-label="Mock interview sessions">
          {[...sessions]
            .map((session, idx) => ({ session, idx }))
            .reverse()
            .map(({ session, idx }) => {
              const id = getSessionId(session, idx);
              const isSelected = id === activeSessionId;
              const isDone = session.status === "completed";
              const verdict = session.debrief?.verdict;
              const score = session.debrief?.overallScore ?? session.debrief?.score;
              const dateLabel = formatShortDate(
                session.createdAt || session.startedAt,
              );

              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`mock-session-pill ${isSelected ? "mock-session-pill--active" : ""}`}
                  onClick={() => setSelectedSessionId(id)}
                >
                  <div className="mock-session-pill__top">
                    <span className="mock-session-pill__round">
                      {formatInterviewRound(session.roundType || "full_loop")}
                    </span>
                    {isDone && verdict ? (
                      <span
                        className={`mock-session-pill__status ${getVerdictClass(verdict)}`}
                      >
                        {verdict}
                        {typeof score === "number" ? ` (${clampScore(score)}%)` : ""}
                      </span>
                    ) : (
                      <span className="mock-session-pill__status mock-session-pill__status--progress">
                        {isDone ? "Completed" : "In Progress"}
                      </span>
                    )}
                  </div>
                  <div className="mock-session-pill__meta">
                    <span>
                      Turn {session.currentTurn || 1}/{session.maxTurns || 6}
                    </span>
                    {dateLabel && <span>• {dateLabel}</span>}
                  </div>
                </button>
              );
            })}
        </div>
      )}

      {/* Active Workspace or Empty State */}
      {activeSession ? (
        <MockSessionWorkspace
          key={activeSessionId}
          session={activeSession}
          sessionId={activeSessionId}
          interviewId={interviewId}
          voiceEnabled={voiceEnabled}
          onToggleVoice={setVoiceEnabled}
          onSendMockReply={onSendMockReply}
          onFinishMockSession={onFinishMockSession}
          autoSpeakOpening={activeSessionId === justStartedSessionId}
        />
      ) : (
        <div className="mock-empty">
          <div className="mock-empty__icon">
            <Sparkles size={22} />
          </div>
          <h3>Simulate a Live AI Interview</h3>
          <p>
            Choose your round type and conversation length above to start an
            adaptive multi-turn interview with a built-in code &amp; system
            notes scratchpad and final hiring debrief.
          </p>
        </div>
      )}
    </section>
  );
};

export default MockInterviewTab;
