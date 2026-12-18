import fs from "fs";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import dotenv from "dotenv";
dotenv.config({ quiet: true });
import puppeteer from "puppeteer";

const client = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

function parseAiJson(rawText) {
  const cleaned = String(rawText || "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

function isTransientGeminiError(error) {
  const status = Number(error?.status ?? error?.code);
  if ([408, 429, 500, 502, 503, 504].includes(status)) return true;
  const message = String(error?.message || error || "");
  return /UNAVAILABLE|high demand|RESOURCE_EXHAUSTED|overloaded|temporarily unavailable/i.test(message);
}

const GEMINI_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];

async function generateJsonWithRetry(prompt) {
  let lastError;
  for (const model of GEMINI_MODELS) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const response = await client.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: { responseMimeType: "application/json" },
        });
        if (!response.text) throw new Error(`Gemini model ${model} returned an empty response`);
        return parseAiJson(response.text);
      } catch (error) {
        lastError = error;
        if (!isTransientGeminiError(error)) throw error;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 1200 * attempt));
        }
      }
    }
  }
  const serviceError = new Error(
    "AI generation is temporarily unavailable. Please retry in 30–60 seconds."
  );
  serviceError.status = 503;
  serviceError.cause = lastError;
  throw serviceError;
}

const ATS_ALIAS_GROUPS = [
  ["node", "node.js", "nodejs"],
  ["react", "react.js", "reactjs"],
  ["next", "next.js", "nextjs"],
  ["express", "express.js", "expressjs"],
  ["typescript", "ts"],
  ["javascript", "js"],
  ["mongodb", "mongo"],
  ["postgresql", "postgres"],
  ["kubernetes", "k8s"],
  ["tailwind", "tailwindcss", "tailwind css"],
  ["python", "python3"],
  ["c++", "cpp"],
  ["c#", "csharp"],
  ["aws", "amazon web services"],
  ["gcp", "google cloud", "google cloud platform"],
  ["ci/cd", "cicd", "ci cd"],
  ["rest api", "rest apis", "restful api", "restful apis"],
];

const ATS_ALIAS_MAP = new Map();
for (const group of ATS_ALIAS_GROUPS) {
  for (const term of group) {
    ATS_ALIAS_MAP.set(term.toLowerCase(), group);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSearchText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function textContainsKeyword(text, keyword) {
  const normalizedText = normalizeSearchText(text);
  const normalizedKeyword = normalizeSearchText(keyword);
  if (!normalizedText || !normalizedKeyword) {
    return false;
  }

  const variants = ATS_ALIAS_MAP.get(normalizedKeyword) || [normalizedKeyword];
  return variants.some((variant) => {
    const escaped = escapeRegex(variant).replace(/\s+/g, "\\s+");
    const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
    return pattern.test(normalizedText);
  });
}

export function verifyAtsKeywords(
  matchedKeywords = [],
  missingKeywords = [],
  candidateText = "",
  jobDescription = "",
) {
  const seen = new Set();
  const combined = [];

  const enqueue = (list, source) => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      const kw = typeof raw === "string" ? raw.trim() : "";
      if (!kw) continue;
      const lower = kw.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      combined.push({ kw, source });
    }
  };

  enqueue(matchedKeywords, "matched");
  enqueue(missingKeywords, "missing");

  const hasJd =
    typeof jobDescription === "string" && jobDescription.trim().length >= 20;

  const verifiedMatched = [];
  const verifiedMissing = [];
  let movedToMatched = 0;
  let movedToMissing = 0;
  let droppedUnlisted = 0;

  for (const { kw, source } of combined) {
    if (hasJd && !textContainsKeyword(jobDescription, kw)) {
      droppedUnlisted += 1;
      continue;
    }

    if (textContainsKeyword(candidateText, kw)) {
      verifiedMatched.push(kw);
      if (source === "missing") {
        movedToMatched += 1;
      }
    } else {
      verifiedMissing.push(kw);
      if (source === "matched") {
        movedToMissing += 1;
      }
    }
  }

  return {
    matchedKeywords: verifiedMatched,
    missingKeywords: verifiedMissing,
    keywordVerification: {
      totalChecked: combined.length,
      movedToMatched,
      movedToMissing,
      droppedUnlisted,
      verifiedAt: new Date(),
    },
  };
}

const EXPERIENCE_LEVEL_GUIDANCE = {
  fresher:
    "Candidate is an entry-level / fresher (0-2 years). Focus on core fundamentals, academic/personal projects, debugging basics, learning agility, and clear structured communication.",
  mid:
    "Candidate is a mid-level engineer (2-5 years). Focus on production ownership, API/component design, testing, performance trade-offs, cross-team collaboration, and measurable delivery.",
  senior:
    "Candidate is a senior/staff engineer (5+ years). Focus on architecture, scalability, distributed systems/trade-offs, mentoring, ambiguity resolution, operational reliability, and business impact.",
};

const INTERVIEW_ROUND_GUIDANCE = {
  full_loop:
    "Balance technical depth, practical problem solving, and behavioral alignment across a full interview loop.",
  technical:
    "Emphasize deep hands-on coding, language/framework internals, debugging, data structures, and implementation trade-offs.",
  system_design:
    "Emphasize architecture, scalability, bottlenecks, data modeling, caching, reliability, and trade-off analysis.",
  behavioral:
    "Emphasize leadership, conflict resolution, ownership, stakeholder communication, and STAR-structured situational stories (while keeping technical questions grounded in past project decisions).",
};

// Zod Schema for AI interview report output
const interviewReportSchema = z.object({
  title: z
    .string()
    .describe("The job title extracted from the job description."),
  matchScore: z.number().min(0).max(100),
  scoreReasoning: z.string(),
  matchedKeywords: z.array(z.string()),
  missingKeywords: z.array(z.string()),
  resumeImprovements: z.array(
    z.object({
      section: z.string(),
      original: z.string(),
      improved: z.string(),
      reason: z.string(),
    }),
  ),
  technicalQuestion: z.array(
    z.object({
      question: z.string(),
      intention: z.string(),
      answer: z.string(),
    }),
  ),
  behavioralQuestion: z.array(
    z.object({
      question: z.string(),
      intention: z.string(),
      answer: z.string(),
    }),
  ),
  skillGap: z.array(
    z.object({
      skill: z.string(),
      severity: z.enum(["low", "medium", "high"]),
      reason: z.string(),
      actionStep: z.string(),
    }),
  ),
  preprationPlan: z.array(
    z.object({
      day: z.string(),
      focus: z.string(),
      tasks: z.array(z.string()),
    }),
  ),
});

const answerEvaluationSchema = z.object({
  score: z.number().min(0).max(100),
  verdict: z.string(),
  strengths: z.array(z.string()),
  missingPoints: z.array(z.string()),
  starFeedback: z.string(),
  improvedAnswer: z.string(),
});

const additionalQuestionsSchema = z.object({
  questions: z
    .array(
      z.object({
        question: z.string(),
        intention: z.string(),
        answer: z.string(),
      }),
    )
    .min(1),
});

const resumeHtmlSchema = z.object({
  html: z
    .string()
    .describe(
      "the html content of the resume which can be converted to PDF using any library like puppeteer or other!",
    ),
});

const mockOpenerSchema = z.object({
  greetingAndQuestion: z.string().min(1),
  focusArea: z.string().min(1),
});

const mockNextTurnSchema = z.object({
  action: z.enum(["follow_up", "next_topic"]),
  interviewerReply: z.string().min(1),
  focusArea: z.string().min(1),
});

const mockDebriefSchema = z.object({
  verdict: z.enum(["Hire", "Lean Hire", "Lean No Hire", "No Hire"]),
  overallScore: z.number().min(0).max(100),
  rubric: z.object({
    technicalDepth: z.number().min(0).max(100),
    problemSolving: z.number().min(0).max(100),
    communication: z.number().min(0).max(100),
    roleFit: z.number().min(0).max(100),
  }),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  nextSteps: z.array(z.string()),
  summary: z.string(),
});

function formatMockTranscript(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) {
    return "No messages yet.";
  }

  return messages
    .map((msg) => {
      const speaker = msg.role === "interviewer" ? "Interviewer" : "Candidate";
      const turnLabel = msg.turnNumber ? `Turn ${msg.turnNumber}` : "Turn";
      const focusLabel = msg.focusArea ? ` [Focus: ${msg.focusArea}]` : "";
      const codeBlock =
        typeof msg.codeSnippet === "string" && msg.codeSnippet.trim()
          ? `\n[Code / Architecture Notes]\n${msg.codeSnippet.trim()}\n[/Code / Architecture Notes]`
          : "";
      return `[${turnLabel}] ${speaker}${focusLabel}:\n${msg.content}${codeBlock}`;
    })
    .join("\n\n");
}

function formatSkillGaps(skillGaps = []) {
  if (!Array.isArray(skillGaps) || skillGaps.length === 0) {
    return "None specified";
  }

  return skillGaps
    .map((gap) => {
      const skill = gap?.skill || "Unknown";
      const severity = gap?.severity || "medium";
      const reason = gap?.reason ? ` - ${gap.reason}` : "";
      return `${skill} (${severity})${reason}`;
    })
    .join("; ");
}

//! generateInterviewReport using Google Gemini API Model
async function generateInterviewReport({
  resume,
  selfDescription,
  jobDescription,
  experienceLevel = "mid",
  interviewRound = "full_loop",
}) {
  const levelGuide =
    EXPERIENCE_LEVEL_GUIDANCE[experienceLevel] || EXPERIENCE_LEVEL_GUIDANCE.mid;
  const roundGuide =
    INTERVIEW_ROUND_GUIDANCE[interviewRound] ||
    INTERVIEW_ROUND_GUIDANCE.full_loop;

  const prompt = `
You are an expert technical interviewer, ATS specialist, and career coach.

Generate a tailored, honest interview preparation report based on the candidate data and interview configuration.

INTERVIEW CONFIGURATION:
- Target Experience Level: ${experienceLevel} (${levelGuide})
- Target Interview Round: ${interviewRound} (${roundGuide})

INPUT:
Resume: ${resume || "Not Provided"}
Candidate Self Description: ${selfDescription || "Not Provided"}
Job Description: ${jobDescription || "Not Provided"}

========================
STRICT OUTPUT & EVIDENCE GROUNDING RULES:
========================
1. Return ONLY valid JSON (no markdown fences, no text before or after).
2. ANTI-HALLUCINATION RULE: NEVER fabricate companies, job titles, roles, dates, tools, frameworks, projects, or numeric metrics/percentages that are not explicitly present in the candidate's Resume or Candidate Self Description.
3. matchScore must be between 0 and 100 and grounded strictly in how well the candidate's resume/profile matches the job description.
4. scoreReasoning must clearly explain why this matchScore was assigned (citing concrete evidence of strengths vs key gaps).
5. matchedKeywords: 5 to 12 concrete skills, tools, frameworks, or domain keywords explicitly found in BOTH the candidate profile (Resume or Self Description) AND the Job Description.
6. missingKeywords: 3 to 10 important skills or qualifications explicitly present in the Job Description that are weak or missing from the candidate profile.
7. resumeImprovements: 3 to 4 actionable rewrite suggestions ({ section, original, improved, reason }) directly tailored to the job description.
   - If quantifiable numbers/metrics are NOT present in the candidate's source text, insert "[Add metric]" placeholders (e.g., "by [Add metric]%") instead of inventing numbers.
   - NEVER insert Job Description tools, frameworks, or skills into "improved" that the candidate does not possess in their Resume or Self Description.
8. Generate EXACTLY:
   - 6 technicalQuestion ({ question, intention, answer }) tailored to ${experienceLevel} level and ${interviewRound} round
   - 4 behavioralQuestion ({ question, intention, answer }) tailored to ${experienceLevel} level and ${interviewRound} round
   - 3 to 5 skillGap ({ skill, severity: "low" | "medium" | "high", reason, actionStep }): explicitly reference the specific Job Description requirement and the candidate's actual resume projects/skills (or explicitly state "not present in resume").
   - 7 preprationPlan ({ day, focus, tasks }): explicitly reference the specific Job Description requirements and the candidate's actual resume projects/skills (or explicitly state "not present in resume" for missing skills) so the preparation path is grounded in real evidence.

========================
REQUIRED JSON FORMAT:
========================
{
  "title": "Extracted Job Title (e.g., Senior Frontend Developer)",
  "matchScore": 85,
  "scoreReasoning": "2-3 sentence honest explanation of fit and score.",
  "matchedKeywords": ["React", "TypeScript", "REST APIs", "Node.js", "Git"],
  "missingKeywords": ["Docker", "GraphQL", "Kubernetes"],
  "resumeImprovements": [
    {
      "section": "Summary",
      "original": "Original snippet or 'Not present in resume'",
      "improved": "Rewritten ATS-optimized bullet or summary with measurable impact",
      "reason": "Why this change improves alignment with the job description"
    }
  ],
  "technicalQuestion": [
    {
      "question": "string",
      "intention": "string",
      "answer": "string"
    }
  ],
  "behavioralQuestion": [
    {
      "question": "string",
      "intention": "string",
      "answer": "string"
    }
  ],
  "skillGap": [
    {
      "skill": "string",
      "severity": "low | medium | high",
      "reason": "Why this matters for the target role",
      "actionStep": "Concrete next step or mini-project to close the gap"
    }
  ],
  "preprationPlan": [
    {
      "day": "Day 1",
      "focus": "string",
      "tasks": ["task1", "task2"]
    }
  ]
}
`;

  try {
    const data = await generateJsonWithRetry(prompt);
    const validatedData = interviewReportSchema.parse(data);
    const candidateText = [resume, selfDescription].filter(Boolean).join("\n");
    const verifiedKeywords = verifyAtsKeywords(
      validatedData.matchedKeywords,
      validatedData.missingKeywords,
      candidateText,
      jobDescription,
    );
    return {
      ...validatedData,
      ...verifiedKeywords,
    };
  } catch (err) {
    console.error("AI report generation/validation error:", err);
    if (isTransientGeminiError(err) || err?.status === 503) throw err;
    const formatError = new Error("AI returned an invalid report format. Please try again.");
    formatError.status = 502;
    formatError.cause = err;
    throw formatError;
  }
}

//! evaluate a candidate's mock interview answer
export const evaluateCandidateAnswer = async ({
  question,
  intention,
  modelAnswer,
  userAnswer,
  jobDescription,
  experienceLevel = "mid",
  category = "technical",
}) => {
  const prompt = `
You are a strict, constructive hiring bar interviewer evaluating a ${experienceLevel}-level candidate's ${category} interview response.

JOB DESCRIPTION:
${jobDescription || "Not Provided"}

QUESTION:
${question}

WHAT THE INTERVIEWER IS TESTING (INTENTION):
${intention}

REFERENCE MODEL ANSWER:
${modelAnswer}

CANDIDATE'S ANSWER:
${userAnswer}

EVALUATION RULES:
1. Evaluate accuracy, completeness, clarity, and ${category === "behavioral" ? "STAR (Situation, Task, Action, Result) structure and ownership" : "technical depth, edge cases, and trade-offs"}.
2. Be HONEST and calibrated. Do NOT inflate the score for vague, off-topic, buzzword-only, or overly short answers (e.g., a 1-sentence generic reply should score low, typically under 35).
3. Return ONLY valid JSON (no markdown fences) matching this exact structure:
{
  "score": 0-100,
  "verdict": "Short 1-line summary (e.g., 'Strong technical depth, minor gap on edge cases' or 'Too brief and lacks concrete examples')",
  "strengths": ["specific positive point 1", "..."],
  "missingPoints": ["specific missing concept or detail 1", "..."],
  "starFeedback": "Specific feedback on structure, clarity, and STAR/technical framing",
  "improvedAnswer": "A strong, natural, interview-ready rewritten version building on the candidate's points"
}
`;

  try {
    const data = await generateJsonWithRetry(prompt, { temperature: 0.2 });
    return answerEvaluationSchema.parse(data);
  } catch (err) {
    console.error("AI Answer Evaluation error:", err);
    throw new Error("Failed to evaluate candidate answer.");
  }
};

//! generate additional non-duplicate interview questions
export const generateAdditionalQuestions = async ({
  resume,
  selfDescription,
  jobDescription,
  experienceLevel = "mid",
  interviewRound = "full_loop",
  category = "technical",
  existingQuestions = [],
  focusTopic = "",
  count = 3,
}) => {
  const safeCount = Math.min(5, Math.max(1, Number(count) || 3));
  const existingList = existingQuestions.length
    ? existingQuestions.map((q, idx) => `${idx + 1}. ${q}`).join("\n")
    : "None";

  const prompt = `
You are an expert technical interviewer generating additional practice questions.

CANDIDATE CONTEXT:
- Experience Level: ${experienceLevel}
- Interview Round: ${interviewRound}
- Category: ${category}
- Optional Focus Topic: ${focusTopic || "General role alignment"}
- Resume: ${resume || "Not Provided"}
- Self Description: ${selfDescription || "Not Provided"}
- Job Description: ${jobDescription || "Not Provided"}

EXISTING QUESTIONS (DO NOT REPEAT OR PARAPHRASE THESE):
${existingList}

INSTRUCTIONS:
1. Generate EXACTLY ${safeCount} brand-new, non-duplicate ${category} interview questions${focusTopic ? ` focused on "${focusTopic}"` : ""}.
2. Each item must include "question", "intention", and a thorough "answer".
3. Return ONLY valid JSON (no markdown fences) in this format:
{
  "questions": [
    {
      "question": "string",
      "intention": "string",
      "answer": "string"
    }
  ]
}
`;

  try {
    const data = await generateJsonWithRetry(prompt, { temperature: 0.35 });
    const validated = additionalQuestionsSchema.parse(data);
    return validated.questions.slice(0, safeCount);
  } catch (err) {
    console.error("AI Additional Questions error:", err);
    throw new Error("Failed to generate additional interview questions.");
  }
};

//! generate live mock interview opener
export const generateMockOpener = async ({
  title,
  jobDescription,
  resume,
  selfDescription,
  experienceLevel = "mid",
  roundType = "full_loop",
  skillGaps = [],
  maxTurns = 6,
}) => {
  const levelGuide =
    EXPERIENCE_LEVEL_GUIDANCE[experienceLevel] || EXPERIENCE_LEVEL_GUIDANCE.mid;
  const roundGuide =
    INTERVIEW_ROUND_GUIDANCE[roundType] || INTERVIEW_ROUND_GUIDANCE.full_loop;

  const prompt = `
You are a senior, realistic human interviewer conducting a live ${roundType} interview for the role of "${title || "Software Engineer"}".

INTERVIEW CONFIGURATION:
- Target Experience Level: ${experienceLevel} (${levelGuide})
- Interview Round: ${roundType} (${roundGuide})
- Planned Turns: ${maxTurns}
- Identified Skill Gaps to Probe: ${formatSkillGaps(skillGaps)}

CANDIDATE & ROLE CONTEXT:
- Job Description: ${jobDescription || "Not Provided"}
- Resume: ${resume || "Not Provided"}
- Self Description: ${selfDescription || "Not Provided"}

INSTRUCTIONS:
1. Greet the candidate briefly and warmly (1-2 natural sentences, setting expectations for this ${maxTurns}-turn ${roundType} session) and immediately ask ONE clear, targeted opening question tailored to the role, ${experienceLevel} level, ${roundType} focus, and candidate background.
2. Do not ask multiple unrelated questions at once.
3. Return ONLY valid JSON (no markdown fences) matching this exact format:
{
  "greetingAndQuestion": "string",
  "focusArea": "short 2-5 word topic label (e.g., 'API Design & Scalability' or 'React State Management')"
}
`;

  try {
    const data = await generateJsonWithRetry(prompt, { temperature: 0.35 });
    return mockOpenerSchema.parse(data);
  } catch (err) {
    console.error("AI Mock Opener error:", err);
    throw new Error("Failed to start mock interview session.");
  }
};

//! generate next interviewer turn in a live mock interview
export const generateMockNextTurn = async ({
  title,
  jobDescription,
  resume,
  selfDescription,
  experienceLevel = "mid",
  roundType = "full_loop",
  messages = [],
  currentTurn = 1,
  maxTurns = 6,
  skillGaps = [],
}) => {
  const levelGuide =
    EXPERIENCE_LEVEL_GUIDANCE[experienceLevel] || EXPERIENCE_LEVEL_GUIDANCE.mid;
  const roundGuide =
    INTERVIEW_ROUND_GUIDANCE[roundType] || INTERVIEW_ROUND_GUIDANCE.full_loop;
  const transcript = formatMockTranscript(messages);
  const nextTurnNumber = currentTurn + 1;

  const prompt = `
You are a senior, realistic human interviewer conducting turn ${nextTurnNumber} of ${maxTurns} in a live ${roundType} interview for "${title || "Software Engineer"}".

INTERVIEW CONFIGURATION:
- Target Experience Level: ${experienceLevel} (${levelGuide})
- Interview Round: ${roundType} (${roundGuide})
- Identified Skill Gaps to Cover: ${formatSkillGaps(skillGaps)}

ROLE & CANDIDATE CONTEXT:
- Job Description: ${jobDescription || "Not Provided"}
- Resume: ${resume || "Not Provided"}
- Self Description: ${selfDescription || "Not Provided"}

CONVERSATION TRANSCRIPT SO FAR:
${transcript}

INSTRUCTIONS:
1. React naturally to the candidate's latest response in 1-2 concise sentences (acknowledge what was strong, incomplete, or interesting, including any [Code / Architecture Notes] if provided).
2. Decide whether to:
   - "follow_up": probe deeper into a gap, edge case, bottleneck, or trade-off in the candidate's last answer, OR
   - "next_topic": transition smoothly to a new relevant area or one of the identified skill gaps not yet covered.
3. Ask ONE focused question (never multiple unrelated questions).
4. Return ONLY valid JSON (no markdown fences) matching this exact format:
{
  "action": "follow_up" | "next_topic",
  "interviewerReply": "your 1-2 sentence reaction followed by your next question",
  "focusArea": "short 2-5 word topic label"
}
`;

  try {
    const data = await generateJsonWithRetry(prompt, { temperature: 0.35 });
    return mockNextTurnSchema.parse(data);
  } catch (err) {
    console.error("AI Mock Next Turn error:", err);
    throw new Error("Failed to generate next interview turn.");
  }
};

//! generate final hiring committee debrief for a mock interview
export const generateMockDebrief = async ({
  title,
  jobDescription,
  experienceLevel = "mid",
  roundType = "full_loop",
  messages = [],
}) => {
  const levelGuide =
    EXPERIENCE_LEVEL_GUIDANCE[experienceLevel] || EXPERIENCE_LEVEL_GUIDANCE.mid;
  const transcript = formatMockTranscript(messages);

  const prompt = `
You are a strict, calibrated hiring committee bar-raiser evaluating a completed ${roundType} mock interview for "${title || "Software Engineer"}" at the ${experienceLevel} level.

TARGET BAR:
- Experience Level: ${experienceLevel} (${levelGuide})
- Interview Round: ${roundType}
- Job Description: ${jobDescription || "Not Provided"}

FULL INTERVIEW TRANSCRIPT:
${transcript}

EVALUATION RULES:
1. Evaluate strictly against the ${experienceLevel} hiring bar for "${title || "Software Engineer"}".
2. Carefully consider both spoken answers and any [Code / Architecture Notes] blocks submitted by the candidate.
3. Be honest and calibrated: vague, superficial, or very brief answers across the session should result in lower scores and a "Lean No Hire" or "No Hire" verdict. Do not inflate scores.
4. "verdict" MUST be one of: "Hire", "Lean Hire", "Lean No Hire", "No Hire".
5. All scores ("overallScore" and each field in "rubric") must be numbers from 0 to 100.
6. Return ONLY valid JSON (no markdown fences) matching this exact format:
{
  "verdict": "Hire" | "Lean Hire" | "Lean No Hire" | "No Hire",
  "overallScore": 0-100,
  "rubric": {
    "technicalDepth": 0-100,
    "problemSolving": 0-100,
    "communication": 0-100,
    "roleFit": 0-100
  },
  "strengths": ["specific observed strength 1", "..."],
  "improvements": ["specific gap or area to improve 1", "..."],
  "nextSteps": ["concrete practice action 1", "..."],
  "summary": "2-4 sentence calibrated hiring committee summary explaining the verdict."
}
`;

  try {
    const data = await generateJsonWithRetry(prompt, { temperature: 0.2 });
    return mockDebriefSchema.parse(data);
  } catch (err) {
    console.error("AI Mock Debrief error:", err);
    throw new Error("Failed to generate mock interview debrief.");
  }
};

//! generate clean ATS-friendly single-column HTML for resume
export const generateResumeHtml = async ({
  resume,
  selfDescription,
  jobDescription,
}) => {
  const prompt = `
You are an Expert ATS-Resume Writer and UI/UX Developer. Generate a highly professional, ATS-optimized resume using the details below:

- Current Resume Details: ${resume || "Not Provided"}
- Target Job Description: ${jobDescription || "Not Provided"}
- Candidate's Self Description: ${selfDescription || "Not Provided"}

STRICT INSTRUCTIONS (MUST FOLLOW):
1. OUTPUT FORMAT: Return ONLY a valid JSON object with a single field named "html". Do NOT wrap the output in markdown (e.g., no \`\`\`json ... \`\`\`). The output must be directly parseable by JSON.parse().
2. ATS-FRIENDLY STRUCTURE:
   - Use a clean, single-column layout. Avoid complex tables or multi-columns.
   - Use standard semantic HTML tags (<h1> for name, <h2> for section headers like "Experience", "Projects", "Skills", <ul> and <li> for bullet points).
3. STYLING & INLINE CSS:
   - Use a modern, highly readable font family (e.g., 'Segoe UI', Roboto, Helvetica, Arial, sans-serif).
   - Use distinct font sizes (e.g., 24px for Name, 18px for Section Headers, 14px for body text).
   - Add a subtle bottom border to section headers (e.g., border-bottom: 1px solid #ccc; padding-bottom: 5px; margin-bottom: 15px;).
   - Ensure adequate spacing (margin/padding) between different sections.
4. PDF PAGE-BREAK PREVENTION (CRITICAL):
   - Every individual job experience, project block, or education block MUST be wrapped in a <div> with this exact inline style: 'style="page-break-inside: avoid; break-inside: avoid; margin-bottom: 15px;"'. This ensures a project doesn't get cut in half across two pages.
5. STRICT ANTI-HALLUCINATION & FACTUAL GROUNDING:
   - Preserve factual accuracy 100%. NEVER invent fake companies, job titles, employment dates, degrees, certifications, projects, skills, or numeric percentages/metrics that are not explicitly found in the provided Current Resume Details or Candidate's Self Description.
   - If metric quantification is missing for an achievement bullet, use "[Add metric]" placeholders (e.g., "reducing latency by [Add metric]") instead of fabricating numbers.
   - Smartly align phrasing and existing verified skills with the "Target Job Description", but NEVER add unverified JD skills or tools the candidate does not possess.
`;

  try {
    const jsonContent = await generateJsonWithRetry(prompt, { temperature: 0.2 });
    const validatedData = resumeHtmlSchema.parse(jsonContent);
    return validatedData.html;
  } catch (error) {
    console.error("error in generateResumeHtml:", error);
    throw new Error("Failed to generate resume HTML");
  }
};

//! generate pdf using the puppeteer library with Windows browser fallbacks
export const generatePdfFromPuppeteer = async (htmlContent) => {
  const launchOptions = {
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  };

  let browser;
  try {
    browser = await puppeteer.launch(launchOptions);
  } catch (launchError) {
    const fallbackPaths = [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    ];
    const executablePath = fallbackPaths.find((candidatePath) =>
      fs.existsSync(candidatePath),
    );

    if (!executablePath) {
      throw launchError;
    }

    browser = await puppeteer.launch({
      ...launchOptions,
      executablePath,
    });
  }

  try {
    const page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: "networkidle0" });

    const pdfBuffer = await page.pdf({
      format: "A4",
      margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
      printBackground: true,
    });

    return pdfBuffer;
  } finally {
    await browser.close();
  }
};

export default generateInterviewReport;
