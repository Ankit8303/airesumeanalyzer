import React, { useEffect, useState } from "react";
import {
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { formatDuration, getScoreClass } from "../constants/interviewConfig";
import { useSpeechDictation } from "../hooks/useSpeechDictation";

const QuestionCard = ({
  item,
  index,
  category,
  isOpen,
  onToggleOpen,
  draftAnswer,
  onDraftChange,
  onEvaluate,
  isEvaluating,
}) => {
  const [showModelAnswer, setShowModelAnswer] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  const {
    isSpeechSupported,
    isListening,
    toggleDictation,
    stopDictation,
  } = useSpeechDictation({
    onTranscript: (transcript) => {
      onDraftChange((prev) =>
        prev && prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript,
      );
    },
  });

  useEffect(() => {
    if (!isTimerRunning) return undefined;
    const intervalId = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(intervalId);
  }, [isTimerRunning]);

  const handleEvaluateClick = () => {
    const trimmed = (draftAnswer || "").trim();
    if (!trimmed) {
      toast.error("Please enter or dictate your answer before evaluating.");
      return;
    }
    stopDictation();
    setIsTimerRunning(false);
    onEvaluate({
      category,
      questionIndex: index,
      userAnswer: trimmed,
    });
  };

  const evaluation = item.evaluation;
  const hasScore = evaluation && typeof evaluation.score === "number";
  const missingPoints =
    evaluation?.missingPoints || evaluation?.missingKeyPoints || [];
  const feedbackText =
    evaluation?.starFeedback ||
    evaluation?.technicalFeedback ||
    evaluation?.feedback ||
    "";
  const improvedAnswer =
    evaluation?.improvedAnswer || evaluation?.suggestedAnswer || "";

  return (
    <div className={`q-card ${isOpen ? "q-card--open" : ""}`}>
      <div
        className="q-card__header"
        onClick={onToggleOpen}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggleOpen();
          }
        }}
        aria-expanded={isOpen}
      >
        <span className="q-card__index">Q{index + 1}</span>
        <h3 className="q-card__question">{item.question}</h3>
        {hasScore && (
          <span
            className={`q-card__score-pill ${getScoreClass(evaluation.score)}`}
          >
            {evaluation.score}/100
          </span>
        )}
        <ChevronDown
          className={`q-card__chevron ${isOpen ? "q-card__chevron--open" : ""}`}
          size={20}
        />
      </div>

      {isOpen && (
        <div className="q-card__body">
          <div className="q-card__section">
            <span className="q-card__tag q-card__tag--intention">
              Intention
            </span>
            <p>{item.intention}</p>
          </div>

          {/* Practice-First Box */}
          <div className="practice-box">
            <div className="practice-box__toolbar">
              <span className="practice-box__title">Your Practice Answer</span>
              <div className="practice-box__controls">
                <div className="timer-control" aria-label="Answer timer">
                  <Clock size={14} />
                  <span className="timer-control__readout">
                    {formatDuration(elapsedSeconds)}
                  </span>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setIsTimerRunning((prev) => !prev)}
                    title={isTimerRunning ? "Pause timer" : "Start timer"}
                    aria-label={isTimerRunning ? "Pause timer" : "Start timer"}
                  >
                    {isTimerRunning ? <Pause size={13} /> : <Play size={13} />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => {
                      setIsTimerRunning(false);
                      setElapsedSeconds(0);
                    }}
                    title="Reset timer"
                    aria-label="Reset timer"
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>

                {isSpeechSupported ? (
                  <button
                    type="button"
                    className={`mic-btn ${isListening ? "mic-btn--active" : ""}`}
                    onClick={toggleDictation}
                    title={
                      isListening ? "Stop voice dictation" : "Dictate answer"
                    }
                  >
                    {isListening ? <Mic size={14} /> : <Mic size={14} />}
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
              </div>
            </div>

            <textarea
              className="practice-box__textarea"
              rows={4}
              value={draftAnswer}
              onChange={(e) => onDraftChange(() => e.target.value)}
              placeholder="Write your answer before checking the model answer... Focus on clarity, trade-offs, and measurable impact."
            />

            <div className="practice-box__actions">
              <button
                type="button"
                className="btn-evaluate"
                onClick={handleEvaluateClick}
                disabled={isEvaluating}
              >
                <Sparkles size={15} />
                <span>
                  {isEvaluating ? "Evaluating..." : "Evaluate My Answer"}
                </span>
              </button>

              <button
                type="button"
                className="btn-toggle-model"
                onClick={() => setShowModelAnswer((prev) => !prev)}
              >
                {showModelAnswer ? <EyeOff size={15} /> : <Eye size={15} />}
                <span>
                  {showModelAnswer ? "Hide Model Answer" : "Show Model Answer"}
                </span>
              </button>
            </div>
          </div>

          {showModelAnswer && (
            <div className="q-card__section q-card__model-answer">
              <span className="q-card__tag q-card__tag--answer">
                Model Answer
              </span>
              <p>{item.answer}</p>
            </div>
          )}

          {evaluation && (
            <div className="eval-panel">
              <div className="eval-panel__header">
                <div className="eval-panel__title-wrap">
                  <span className="q-card__tag q-card__tag--eval">
                    AI Evaluation
                  </span>
                  {evaluation.verdict && (
                    <span className="eval-panel__verdict">
                      {evaluation.verdict}
                    </span>
                  )}
                </div>
                {hasScore && (
                  <span
                    className={`eval-panel__score ${getScoreClass(evaluation.score)}`}
                  >
                    {evaluation.score} / 100
                  </span>
                )}
              </div>

              {(evaluation.strengths?.length > 0 ||
                missingPoints.length > 0) && (
                <div className="eval-panel__grid">
                  {evaluation.strengths?.length > 0 && (
                    <div className="eval-panel__box eval-panel__box--strengths">
                      <h5>
                        <CheckCircle2 size={14} /> Strengths
                      </h5>
                      <ul>
                        {evaluation.strengths.map((point, idx) => (
                          <li key={idx}>{point}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {missingPoints.length > 0 && (
                    <div className="eval-panel__box eval-panel__box--missing">
                      <h5>
                        <AlertCircle size={14} /> Missing Key Points
                      </h5>
                      <ul>
                        {missingPoints.map((point, idx) => (
                          <li key={idx}>{point}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {feedbackText && (
                <div className="eval-panel__block">
                  <h5>STAR / Technical Feedback</h5>
                  <p>{feedbackText}</p>
                </div>
              )}

              {improvedAnswer && (
                <div className="eval-panel__block eval-panel__block--improved">
                  <h5>Suggested Improved Answer</h5>
                  <p>{improvedAnswer}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default QuestionCard;
