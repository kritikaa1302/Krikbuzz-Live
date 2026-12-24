
import { Ball } from "../models/Ball";

const endpoint = "https://api.groq.com/openai/v1/chat/completions";

const model =
  process.env.GROQ_MODEL || "openai/gpt-oss-120b";

async function askAI(
  system: string,
  user: string,
  temperature = 0.2
): Promise<string> {
  const key = process.env.GROQ_API_KEY;

  if (!key) {
    throw new Error("GROQ_API_KEY is not configured");
  }

  console.log("Groq key loaded:", Boolean(key));
  console.log("Groq model:", model);

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model,
      temperature,
      max_tokens: 512,
      reasoning_effort: "low",
      include_reasoning: false,
      messages: [
        {
          role: "system",
          content: system
        },
        {
          role: "user",
          content: user
        }
      ]
    }),
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    const errorBody = await response.text();

    console.error(
      "Groq API error:",
      response.status,
      errorBody
    );

    throw new Error(`Groq request failed: ${response.status}`);
  }

  const data: any = await response.json();

  console.log(
    "Groq finish reason:",
    data.choices?.[0]?.finish_reason
  );

  console.log("Groq usage:", data.usage);

  const answer = data.choices?.[0]?.message?.content;

  if (typeof answer !== "string" || !answer.trim()) {
    console.error(
      "Groq empty response:",
      JSON.stringify(data)
    );

    throw new Error("Empty AI response");
  }

  return answer.trim();
}

// ------------------------------------------
// 1. AI BALL-BY-BALL COMMENTARY
// ------------------------------------------

export async function generateCommentary(ball: any): Promise<string> {
  return askAI(
    `You are a professional cricket commentator.

    Write exactly one short, engaging cricket commentary sentence.

    Use ONLY the supplied delivery facts.
    Do not invent statistics, player actions or match context.
    Maximum 20 words.
    Return commentary only.`,
    JSON.stringify(ball),
    0.5
  );
}

// ------------------------------------------
// 2. AI CHAT MODERATION
// ------------------------------------------

export async function moderateChatMessage(
  text: string
): Promise<{ allowed: boolean; reason?: string }> {
  const raw = await askAI(
    `You are a cricket community chat moderator.

    Block:
    - Threats and targeted abuse
    - Harassment
    - Hateful slurs
    - Sexual harassment

    Allow:
    - Normal cricket discussions
    - Friendly banter
    - Sports criticism
    - Match reactions

    Return ONLY valid JSON:
    {"allowed":true,"reason":"short reason"}

    Never return markdown.`,
    JSON.stringify({ message: text }),
    0
  );

  let parsed: any;

  try {
    const cleaned = raw
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error("Invalid AI moderation response");
  }

  if (typeof parsed.allowed !== "boolean") {
    throw new Error("Invalid moderation response");
  }

  return {
    allowed: parsed.allowed,
    reason:
      typeof parsed.reason === "string"
        ? parsed.reason
        : undefined
  };
}

// ------------------------------------------
// 3. ASK THE MATCH
// ------------------------------------------

const refusal =
  "I don't have enough match data to answer that reliably.";

export async function answerMatchQuestion(
  matchId: string,
  question: string
): Promise<string> {
  const q = question.toLowerCase();

  const balls = await Ball.find({ matchId })
    .sort({ seq: 1 })
    .lean();

  if (!balls.length) {
    return refusal;
  }

  // Use the latest innings for current-innings questions.
  const latestInnings = balls[balls.length - 1].innings;

  const currentBalls = balls.filter(
    b => b.innings === latestInnings
  );

  let facts: any = null;

  // TOP SCORER
  if (
    /top scorer|highest scorer|most runs|who.*scor/.test(q)
  ) {
    const totals = new Map<string, number>();

    for (const ball of currentBalls) {
      const name = String(ball.batsman || "Unknown");

      totals.set(
        name,
        (totals.get(name) || 0) +
          Number(ball.batterRuns || 0)
      );
    }

    const top = [...totals.entries()].sort(
      (a, b) => b[1] - a[1]
    )[0];

    if (top) {
      facts = {
        player: top[0],
        runs: top[1],
        innings: latestInnings
      };
    }
  }

  // WICKETS
  else if (/wicket|out|dismiss/.test(q)) {
    facts = {
      wickets: currentBalls.filter(b => b.wicket).length,
      innings: latestInnings
    };
  }

  // RUN RATE
  else if (/run rate|current rate|crr/.test(q)) {
    const ball = currentBalls[currentBalls.length - 1];

    const legalBalls = Number(ball.legalBalls || 0);

    if (legalBalls > 0) {
      facts = {
        runRate: Number(
          (
            Number(ball.totalRuns) /
            (legalBalls / 6)
          ).toFixed(2)
        ),
        innings: latestInnings
      };
    }
  }

  // LAST OVER
  else if (/last over|previous over/.test(q)) {
    const lastBall = currentBalls[currentBalls.length - 1];

    const group = currentBalls.filter(
      b => b.over === lastBall.over
    );

    facts = {
      over: lastBall.over + 1,
      runs: group.reduce(
        (sum, b) => sum + Number(b.runs || 0),
        0
      ),
      innings: latestInnings
    };
  }

  // SIXES
  else if (/six|sixes/.test(q)) {
    facts = {
      sixes: currentBalls.filter(
        b => Number(b.batterRuns) === 6
      ).length,
      innings: latestInnings
    };
  }

  // FOURS
  else if (/four|fours/.test(q)) {
    facts = {
      fours: currentBalls.filter(
        b => Number(b.batterRuns) === 4
      ).length,
      innings: latestInnings
    };
  }

  // TOTAL SCORE
  else if (/total runs|score|how many runs/.test(q)) {
    const lastBall = currentBalls[currentBalls.length - 1];

    facts = {
      runs: lastBall.totalRuns,
      wickets: lastBall.totalWickets,
      innings: latestInnings
    };
  }

  if (!facts) {
    return refusal;
  }

  try {
    return await askAI(
      `You are an intelligent cricket match assistant.

      Answer using ONLY the verified JSON facts.
      Never invent player names, scores or statistics.
      Keep the answer concise.
      If the facts do not answer the question, say so.`,
      JSON.stringify({
        question,
        verifiedFacts: facts
      }),
      0
    );
  } catch (error) {
    console.error("Ask the Match AI failed:", error);

    // Deterministic fallback responses.
    if (facts.player) {
      return `${facts.player} is the top scorer with ${facts.runs} runs in innings ${facts.innings}.`;
    }

    if (facts.wickets !== undefined) {
      return `${facts.wickets} wickets have fallen in innings ${facts.innings}.`;
    }

    if (facts.runRate !== undefined) {
      return `The current run rate is ${facts.runRate}.`;
    }

    if (facts.over !== undefined) {
      return `The ${facts.over}th over produced ${facts.runs} runs.`;
    }

    if (facts.sixes !== undefined) {
      return `${facts.sixes} sixes have been recorded.`;
    }

    if (facts.fours !== undefined) {
      return `${facts.fours} fours have been recorded.`;
    }

    if (facts.runs !== undefined) {
      return `The current score is ${facts.runs}/${facts.wickets}.`;
    }

    return refusal;
  }
}
