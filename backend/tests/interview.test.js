import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  verifyAtsKeywords,
  generatePdfFromPuppeteer,
} from "../src/services/ai.services.js";

const BASE_URL = "http://localhost:3000";

const SAMPLE_JOB_DESCRIPTION = `
Senior Backend Engineer - Distributed Systems
Requirements:
- 5+ years building scalable backend services using Node.js, TypeScript, and Express.
- Deep experience with MongoDB, PostgreSQL, Redis caching, and Docker/Kubernetes.
- Strong understanding of REST API design, system architecture, observability, and CI/CD pipelines.
`;

const SAMPLE_RESUME_TEXT = `
Alex Rivera
Senior Backend Engineer | alex.rivera@example.com
Experience:
- Lead Backend Engineer at CloudScale (2021 - Present): Architected high-throughput microservices with NodeJS, TypeScript, and Express.js handling 50k RPS. Managed Mongo databases, Redis distributed caches, and automated CI/CD deployments.
- Software Engineer at DataFlow (2018 - 2021): Built REST APIs, event-driven workers, and monitoring dashboards with Node.js and PostgreSQL.
Skills: NodeJS, TypeScript, Express, Mongo, PostgreSQL, Redis, REST APIs, CI/CD.
`;

async function assertServerReachable() {
  let response;
  try {
    response = await fetch(`${BASE_URL}/`);
  } catch (error) {
    assert.fail(
      `Live server at ${BASE_URL} is not reachable (${error.message}). Start the backend on port 3000 before running integration tests.`,
    );
  }
  assert.equal(
    response.status,
    200,
    `Expected ${BASE_URL}/ to return HTTP 200, got ${response.status}`,
  );
  const body = await response.json();
  assert.equal(body.success, true, "Expected health check success: true");
}

function buildPdfFormData(bytes, filename = "resume.pdf") {
  const formData = new FormData();
  const blob = new Blob([bytes], { type: "application/pdf" });
  formData.append("resume", blob, filename);
  return formData;
}

describe("verifyAtsKeywords unit tests", () => {
  test("treats known ATS aliases as equivalent (NodeJS -> Node.js, Mongo -> MongoDB)", () => {
    const jd =
      "We are hiring a backend engineer proficient in Node.js and MongoDB for API development.";
    const candidate =
      "Developed production microservices using NodeJS and Mongo over 5 years.";

    const result = verifyAtsKeywords(
      ["Node.js", "MongoDB"],
      [],
      candidate,
      jd,
    );

    assert.deepEqual(result.matchedKeywords, ["Node.js", "MongoDB"]);
    assert.deepEqual(result.missingKeywords, []);
    assert.equal(result.keywordVerification.totalChecked, 2);
    assert.equal(result.keywordVerification.movedToMatched, 0);
    assert.equal(result.keywordVerification.movedToMissing, 0);
    assert.equal(result.keywordVerification.droppedUnlisted, 0);
  });

  test("moves false-positive matchedKeywords absent from candidate text to missingKeywords", () => {
    const jd =
      "Looking for an engineer experienced in Node.js, Kubernetes, and Docker.";
    const candidate =
      "Built REST services using NodeJS and Docker in production.";

    const result = verifyAtsKeywords(
      ["Node.js", "Kubernetes"],
      ["Docker"],
      candidate,
      jd,
    );

    assert.ok(result.matchedKeywords.includes("Node.js"));
    assert.ok(result.matchedKeywords.includes("Docker"));
    assert.deepEqual(result.missingKeywords, ["Kubernetes"]);
    assert.equal(result.keywordVerification.movedToMissing, 1);
    assert.equal(result.keywordVerification.movedToMatched, 1);
  });

  test("moves false-negative missingKeywords present in candidate text to matchedKeywords", () => {
    const jd =
      "Required skills: MongoDB, PostgreSQL, and TypeScript for backend systems.";
    const candidate =
      "Hands-on experience with Mongo and TypeScript across multiple services.";

    const result = verifyAtsKeywords(
      [],
      ["MongoDB", "PostgreSQL"],
      candidate,
      jd,
    );

    assert.deepEqual(result.matchedKeywords, ["MongoDB"]);
    assert.deepEqual(result.missingKeywords, ["PostgreSQL"]);
    assert.equal(result.keywordVerification.movedToMatched, 1);
    assert.equal(result.keywordVerification.movedToMissing, 0);
  });

  test("drops keywords not present in the job description", () => {
    const jd =
      "Senior engineer role requiring Node.js and PostgreSQL expertise.";
    const candidate =
      "Experienced with Node.js, GraphQL, Rust, and PostgreSQL.";

    const result = verifyAtsKeywords(
      ["Node.js", "GraphQL"],
      ["Rust", "PostgreSQL"],
      candidate,
      jd,
    );

    assert.deepEqual(result.matchedKeywords, ["Node.js", "PostgreSQL"]);
    assert.deepEqual(result.missingKeywords, []);
    assert.equal(result.keywordVerification.droppedUnlisted, 2);
    assert.equal(result.keywordVerification.movedToMatched, 1);
  });
});

describe("Live E2E API Integration tests", () => {
  test("GET / health returns 200 and success: true", async () => {
    await assertServerReachable();
  });

  test("POST /api/interview/extract-resume validates missing, corrupted, blank, and real PDFs", async (t) => {
    await assertServerReachable();

    await t.test("returns 400 when no file is uploaded", async () => {
      const res = await fetch(`${BASE_URL}/api/interview/extract-resume`, {
        method: "POST",
        body: new FormData(),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.success, false);
    });

    await t.test("returns 400 for corrupted PDF bytes", async () => {
      const corruptedBytes = Buffer.from(
        "%PDF-1.4\nthis-is-corrupted-and-invalid-pdf-content",
      );
      const res = await fetch(`${BASE_URL}/api/interview/extract-resume`, {
        method: "POST",
        body: buildPdfFormData(corruptedBytes, "corrupted.pdf"),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.success, false);
    });

    await t.test("returns 400 for blank/tiny PDF (< 50 chars)", async () => {
      const tinyPdf = await generatePdfFromPuppeteer(
        "<html><body><p>Hi</p></body></html>",
      );
      const res = await fetch(`${BASE_URL}/api/interview/extract-resume`, {
        method: "POST",
        body: buildPdfFormData(tinyPdf, "tiny.pdf"),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.success, false);
    });

    await t.test(
      "returns 200 with extracted text and charCount >= 50 for real text-based PDF",
      async () => {
        const realPdf = await generatePdfFromPuppeteer(`
          <html>
            <body style="font-family: Arial, sans-serif; padding: 24px;">
              <h1>Alex Rivera</h1>
              <h2>Senior Backend Engineer</h2>
              <p>Built distributed Node.js, TypeScript, Express, and MongoDB services serving 50,000 requests per second with Redis caching and CI/CD pipelines.</p>
            </body>
          </html>
        `);
        const res = await fetch(`${BASE_URL}/api/interview/extract-resume`, {
          method: "POST",
          body: buildPdfFormData(realPdf, "valid-resume.pdf"),
        });
        assert.equal(res.status, 200);
        const body = await res.json();
        assert.equal(body.success, true);
        assert.equal(typeof body.text, "string");
        assert.ok(body.charCount >= 50, `Expected charCount >= 50, got ${body.charCount}`);
        assert.ok(body.text.includes("Alex Rivera"));
      },
    );
  });

  test("POST /api/interview validation rejects empty JD or missing candidate profile", async (t) => {
    await assertServerReachable();

    await t.test("returns 400 when jobDescription is empty", async () => {
      const res = await fetch(`${BASE_URL}/api/interview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobDescription: "   ",
          selfDescription: "Senior backend engineer with 6 years of Node.js experience.",
        }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.success, false);
    });

    await t.test(
      "returns 400 when both resume and selfDescription are missing",
      async () => {
        const res = await fetch(`${BASE_URL}/api/interview`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            jobDescription: SAMPLE_JOB_DESCRIPTION,
          }),
        });
        assert.equal(res.status, 400);
        const body = await res.json();
        assert.equal(body.success, false);
      },
    );
  });

  test("Full interview report, evaluation, questions, roadmap, resume PDF, mock interview, and delete lifecycle", async (t) => {
    await assertServerReachable();

    let reportId = null;
    let cleanedUp = false;
    let createdReport = null;

    try {
      await t.test(
        "POST /api/interview creates senior system_design report (201)",
        async () => {
          const res = await fetch(`${BASE_URL}/api/interview`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              extractedResumeText: SAMPLE_RESUME_TEXT,
              jobDescription: SAMPLE_JOB_DESCRIPTION,
              experienceLevel: "senior",
              interviewRound: "system_design",
            }),
          });
          assert.equal(res.status, 201);
          const body = await res.json();
          assert.equal(body.success, true);

          createdReport = body.interviewReport;
          assert.ok(createdReport?._id, "Expected createdReport._id");
          reportId = createdReport._id;

          assert.equal(createdReport.experienceLevel, "senior");
          assert.equal(createdReport.interviewRound, "system_design");
          assert.ok(
            createdReport.keywordVerification &&
              typeof createdReport.keywordVerification.totalChecked === "number",
            "Expected keywordVerification object with totalChecked",
          );
          assert.equal(typeof createdReport.scoreReasoning, "string");
          assert.ok(createdReport.scoreReasoning.length > 0);
          assert.ok(Array.isArray(createdReport.matchedKeywords));
          assert.ok(Array.isArray(createdReport.missingKeywords));
          assert.ok(Array.isArray(createdReport.resumeImprovements));
          assert.ok(
            Array.isArray(createdReport.technicalQuestion) &&
              createdReport.technicalQuestion.length > 0,
          );
          assert.ok(
            Array.isArray(createdReport.behavioralQuestion) &&
              createdReport.behavioralQuestion.length > 0,
          );
          assert.ok(Array.isArray(createdReport.skillGap));
          assert.ok(
            Array.isArray(createdReport.preprationPlan) &&
              createdReport.preprationPlan.length > 0,
          );
        },
      );

      await t.test(
        "GET /api/interview and GET /api/interview/report/:id return the created report",
        async () => {
          assert.ok(reportId, "Report must be created first");

          const listRes = await fetch(`${BASE_URL}/api/interview`);
          assert.equal(listRes.status, 200);
          const listBody = await listRes.json();
          assert.equal(listBody.success, true);
          assert.ok(
            Array.isArray(listBody.interviewReports) &&
              listBody.interviewReports.some((item) => item._id === reportId),
            "Created report should appear in GET /api/interview list",
          );

          const detailRes = await fetch(
            `${BASE_URL}/api/interview/report/${reportId}`,
          );
          assert.equal(detailRes.status, 200);
          const detailBody = await detailRes.json();
          assert.equal(detailBody.success, true);
          assert.equal(detailBody.interviewReport._id, reportId);
          assert.equal(detailBody.interviewReport.title, createdReport.title);
        },
      );

      await t.test(
        "POST /api/interview/:id/evaluate rejects empty answer (400) and evaluates valid answer (200)",
        async () => {
          assert.ok(reportId, "Report must be created first");

          const invalidRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/evaluate`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                category: "technical",
                questionIndex: 0,
                userAnswer: "   ",
              }),
            },
          );
          assert.equal(invalidRes.status, 400);

          const validRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/evaluate`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                category: "technical",
                questionIndex: 0,
                userAnswer:
                  "To scale this system, I would partition traffic behind a stateless API gateway, introduce Redis read-through caching with TTL jitter to avoid stampedes, shard MongoDB by tenant key, and monitor p99 latency and error budgets via OpenTelemetry.",
              }),
            },
          );
          assert.equal(validRes.status, 200);
          const body = await validRes.json();
          assert.equal(body.success, true);
          assert.equal(typeof body.evaluation?.score, "number");
          assert.ok(
            body.evaluation.score >= 0 && body.evaluation.score <= 100,
          );
          assert.equal(typeof body.evaluation?.verdict, "string");
          assert.ok(body.evaluation.verdict.length > 0);

          const persistedEval =
            body.interviewReport?.technicalQuestion?.[0]?.evaluation;
          assert.ok(persistedEval, "Expected persisted evaluation on technicalQuestion[0]");
          assert.equal(persistedEval.score, body.evaluation.score);
          assert.equal(persistedEval.verdict, body.evaluation.verdict);
        },
      );

      await t.test(
        "POST /api/interview/:id/questions appends count: 2 new questions",
        async () => {
          assert.ok(reportId, "Report must be created first");
          const beforeRes = await fetch(
            `${BASE_URL}/api/interview/report/${reportId}`,
          );
          const beforeBody = await beforeRes.json();
          const initialCount = beforeBody.interviewReport.technicalQuestion.length;

          const res = await fetch(
            `${BASE_URL}/api/interview/${reportId}/questions`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                category: "technical",
                count: 2,
                focusTopic: "Distributed caching and backpressure",
              }),
            },
          );
          assert.equal(res.status, 200);
          const body = await res.json();
          assert.equal(body.success, true);
          assert.equal(body.addedQuestions.length, 2);
          assert.equal(
            body.interviewReport.technicalQuestion.length,
            initialCount + 2,
          );
        },
      );

      await t.test(
        "PATCH /api/interview/:id/roadmap toggles (0, 0) completion state",
        async () => {
          assert.ok(reportId, "Report must be created first");

          const completeRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/roadmap`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                dayIndex: 0,
                taskIndex: 0,
                completed: true,
              }),
            },
          );
          assert.equal(completeRes.status, 200);
          const completeBody = await completeRes.json();
          assert.equal(completeBody.success, true);
          assert.ok(
            completeBody.interviewReport.preprationPlan[0].completedTaskIndices.includes(
              0,
            ),
          );

          const uncompleteRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/roadmap`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                dayIndex: 0,
                taskIndex: 0,
                completed: false,
              }),
            },
          );
          assert.equal(uncompleteRes.status, 200);
          const uncompleteBody = await uncompleteRes.json();
          assert.equal(uncompleteBody.success, true);
          assert.equal(
            uncompleteBody.interviewReport.preprationPlan[0].completedTaskIndices.includes(
              0,
            ),
            false,
          );
        },
      );

      await t.test(
        "POST /api/interview/resume/preview/:id and /pdf/:id generate HTML and valid PDF",
        async () => {
          assert.ok(reportId, "Report must be created first");

          const previewRes = await fetch(
            `${BASE_URL}/api/interview/resume/preview/${reportId}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            },
          );
          assert.equal(previewRes.status, 200);
          const previewBody = await previewRes.json();
          assert.equal(previewBody.success, true);
          assert.equal(typeof previewBody.html, "string");
          assert.ok(previewBody.html.length > 0 && previewBody.html.includes("<"));

          const pdfRes = await fetch(
            `${BASE_URL}/api/interview/resume/pdf/${reportId}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({}),
            },
          );
          assert.equal(pdfRes.status, 200);
          const contentType = pdfRes.headers.get("content-type") || "";
          const contentDisposition =
            pdfRes.headers.get("content-disposition") || "";
          assert.ok(
            contentType.includes("application/pdf"),
            `Expected application/pdf content-type, got ${contentType}`,
          );
          assert.ok(
            contentDisposition.includes('filename="resume_'),
            `Expected content-disposition with filename="resume_, got ${contentDisposition}`,
          );

          const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
          assert.equal(pdfBuffer.subarray(0, 5).toString("ascii"), "%PDF-");
        },
      );

      await t.test(
        "Mock Interview lifecycle: start -> end(0 replies => 400) -> reply with codeSnippet -> end => debrief",
        async () => {
          assert.ok(reportId, "Report must be created first");

          const startRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/mock/start`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                roundType: "system_design",
                maxTurns: 4,
              }),
            },
          );
          assert.equal(startRes.status, 201);
          const startBody = await startRes.json();
          assert.equal(startBody.success, true);
          const session = startBody.session;
          assert.ok(session?._id, "Expected mock session _id");
          const sessionId = session._id;
          assert.equal(session.currentTurn, 1);
          assert.equal(session.status, "in_progress");
          assert.equal(session.messages.length, 1);
          assert.equal(session.messages[0].role, "interviewer");
          assert.equal(session.messages[0].turnNumber, 1);

          const earlyEndRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/mock/${sessionId}/end`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ durationSeconds: 10 }),
            },
          );
          assert.equal(earlyEndRes.status, 400);

          const codeSnippet =
            "const rateLimiter = new SlidingWindowLimiter({ windowMs: 60000, max: 100 });";
          const replyRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/mock/${sessionId}/reply`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                answer:
                  "I would place a distributed Redis-backed sliding-window rate limiter at the API gateway and shed non-critical traffic with 429 Retry-After headers.",
                codeSnippet,
                durationSeconds: 45,
              }),
            },
          );
          assert.equal(replyRes.status, 200);
          const replyBody = await replyRes.json();
          assert.equal(replyBody.success, true);
          assert.equal(replyBody.completed, false);
          assert.equal(replyBody.session.currentTurn, 2);

          const candidateMessages = replyBody.session.messages.filter(
            (m) => m.role === "candidate",
          );
          assert.equal(candidateMessages.length, 1);
          assert.equal(candidateMessages[0].codeSnippet, codeSnippet);

          const interviewerMessages = replyBody.session.messages.filter(
            (m) => m.role === "interviewer",
          );
          assert.equal(interviewerMessages.length, 2);
          assert.equal(interviewerMessages[1].turnNumber, 2);

          const endRes = await fetch(
            `${BASE_URL}/api/interview/${reportId}/mock/${sessionId}/end`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ durationSeconds: 95 }),
            },
          );
          assert.equal(endRes.status, 200);
          const endBody = await endRes.json();
          assert.equal(endBody.success, true);
          assert.equal(endBody.session.status, "completed");

          const debrief = endBody.session.debrief;
          assert.ok(debrief, "Expected debrief object");
          assert.ok(
            ["Hire", "Lean Hire", "Lean No Hire", "No Hire"].includes(
              debrief.verdict,
            ),
            `Unexpected verdict: ${debrief.verdict}`,
          );
          assert.equal(typeof debrief.overallScore, "number");
          assert.ok(
            debrief.overallScore >= 0 && debrief.overallScore <= 100,
          );
          assert.equal(typeof debrief.rubric?.technicalDepth, "number");
          assert.equal(typeof debrief.rubric?.problemSolving, "number");
          assert.equal(typeof debrief.rubric?.communication, "number");
          assert.equal(typeof debrief.rubric?.roleFit, "number");
        },
      );

      await t.test(
        "DELETE /api/interview/:id removes report and subsequent GET returns 404",
        async () => {
          assert.ok(reportId, "Report must be created first");

          const delRes = await fetch(`${BASE_URL}/api/interview/${reportId}`, {
            method: "DELETE",
          });
          assert.equal(delRes.status, 200);
          const delBody = await delRes.json();
          assert.equal(delBody.success, true);
          cleanedUp = true;

          const getRes = await fetch(
            `${BASE_URL}/api/interview/report/${reportId}`,
          );
          assert.equal(getRes.status, 404);
        },
      );
    } finally {
      if (reportId && !cleanedUp) {
        await fetch(`${BASE_URL}/api/interview/${reportId}`, {
          method: "DELETE",
        }).catch(() => {});
      }
    }
  });
});
