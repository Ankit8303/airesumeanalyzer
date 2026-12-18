export const EXPERIENCE_LEVELS = [
  { value: "fresher", label: "Fresher / Junior" },
  { value: "mid", label: "Mid-Level" },
  { value: "senior", label: "Senior / Lead" },
];

export const INTERVIEW_ROUNDS = [
  { value: "full_loop", label: "Full Loop" },
  { value: "technical", label: "Technical" },
  { value: "system_design", label: "System Design" },
  { value: "behavioral", label: "Behavioral" },
];

export const formatExperienceLevel = (value) =>
  EXPERIENCE_LEVELS.find((item) => item.value === value)?.label || value || "";

export const formatInterviewRound = (value) =>
  INTERVIEW_ROUNDS.find((item) => item.value === value)?.label || value || "";

export const getVerdictClass = (verdict = "") => {
  const normalized = String(verdict).toLowerCase().trim();
  if (normalized === "hire") return "verdict--hire";
  if (normalized === "lean hire" || normalized === "lean_hire") {
    return "verdict--lean-hire";
  }
  if (normalized === "lean no hire" || normalized === "lean_no_hire") {
    return "verdict--lean-no-hire";
  }
  if (normalized === "no hire" || normalized === "no_hire") {
    return "verdict--no-hire";
  }
  return "verdict--neutral";
};

export const getScoreClass = (score = 0) => {
  if (score >= 75) return "score--high";
  if (score >= 50) return "score--mid";
  return "score--low";
};

export const formatDuration = (totalSeconds) => {
  const safeSeconds = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const mins = String(Math.floor(safeSeconds / 60)).padStart(2, "0");
  const secs = String(safeSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
};
