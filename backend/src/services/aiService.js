const config = require('../config/env');

const VALID_SENTIMENTS = ['Positive', 'Negative', 'Neutral'];

const extractJson = (rawText) => {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Empty response from LLM');
  }

  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const jsonText = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    return JSON.parse(jsonText);
  } catch (_err) {
    const firstBrace = jsonText.indexOf('{');
    const lastBrace = jsonText.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(jsonText.slice(firstBrace, lastBrace + 1));
    }
    throw new Error('Invalid JSON returned by LLM');
  }
};

const validateAnalysisPayload = (payload) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('AI response must be a JSON object');
  }

  const { sentiment, confidence, keyIssue, summary } = payload;

  if (!VALID_SENTIMENTS.includes(sentiment)) {
    throw new Error(
      `Invalid sentiment "${sentiment}". Expected one of: ${VALID_SENTIMENTS.join(', ')}`
    );
  }

  const numericConfidence = Number(confidence);
  if (!Number.isFinite(numericConfidence) || numericConfidence < 0 || numericConfidence > 1) {
    throw new Error('Invalid confidence score. Expected a number between 0 and 1');
  }

  if (typeof keyIssue !== 'string' || keyIssue.trim().length === 0) {
    throw new Error('Invalid keyIssue. Expected a non-empty string');
  }

  if (typeof summary !== 'string' || summary.trim().length === 0) {
    throw new Error('Invalid summary. Expected a non-empty string');
  }

  return {
    sentiment,
    confidence: Number(numericConfidence.toFixed(2)),
    keyIssue: keyIssue.trim(),
    summary: summary.trim(),
  };
};

const callGemini = async (prompt) => {
  const model = config.llmModel || 'gemini-2.0-flash';
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(config.llmApiKey)}`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(`Gemini API error (${response.status}): ${errorText || response.statusText}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new Error('Gemini API returned no content');
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
};

const callChatCompletions = async ({ prompt, endpoint, model, providerName }) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.llmApiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a precise customer feedback analytics engine. Always respond with valid JSON only.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `${providerName} API error (${response.status}): ${errorText || response.statusText}`
      );
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content;
    if (!text) {
      throw new Error(`${providerName} API returned no content`);
    }

    return text;
  } finally {
    clearTimeout(timeout);
  }
};

const callOpenAI = async (prompt) => {
  const model = config.llmModel || 'gpt-4o-mini';
  const baseUrl = (config.llmBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  return callChatCompletions({
    prompt,
    endpoint: `${baseUrl}/chat/completions`,
    model,
    providerName: 'OpenAI',
  });
};

const callGroq = async (prompt) => {
  const model = config.llmModel || 'llama-3.3-70b-versatile';
  return callChatCompletions({
    prompt,
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    model,
    providerName: 'Groq',
  });
};

const isAiConfigured = () => Boolean(config.llmApiKey && config.llmApiKey.trim().length > 0);

const generateJsonFromPrompt = async (prompt) => {
  if (!isAiConfigured()) {
    throw new Error('LLM API key is not configured');
  }

  let rawText;
  switch (config.llmProvider) {
    case 'openai':
      rawText = await callOpenAI(prompt);
      break;
    case 'groq':
      rawText = await callGroq(prompt);
      break;
    case 'gemini':
      rawText = await callGemini(prompt);
      break;
    default:
      throw new Error(`Unsupported LLM provider: ${config.llmProvider}`);
  }

  return extractJson(rawText);
};

const analyzeFeedback = async ({ feedbackText, productName = '', category = '', rating = null }) => {
  const prompt = `Analyze the following customer feedback and return ONLY a JSON object with this exact structure:
{
  "sentiment": "Positive" | "Negative" | "Neutral",
  "confidence": <number between 0 and 1>,
  "keyIssue": "<concise main issue or positive observation in 3-8 words>",
  "summary": "<one concise sentence summarizing the feedback>"
}

Context:
- Product: ${productName || 'Unknown'}
- Category: ${category || 'General'}
- Customer Rating (1-5): ${rating !== null ? rating : 'N/A'}

Customer Feedback:
"""
${feedbackText}
"""`;

  const parsed = await generateJsonFromPrompt(prompt);
  return validateAnalysisPayload(parsed);
};

module.exports = {
  analyzeFeedback,
  generateJsonFromPrompt,
  validateAnalysisPayload,
  extractJson,
  isAiConfigured,
};

