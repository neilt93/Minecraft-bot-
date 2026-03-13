const http = require('http');
const https = require('https');
const config = require('../config');

class LLMBrain {
  constructor() {
    this.url = config.ollama.url;
    this.model = config.ollama.model;
    this.conversationHistory = [];
    this.maxHistory = 20;
  }

  async generate(prompt, systemPrompt) {
    const body = JSON.stringify({
      model: this.model,
      prompt,
      system: systemPrompt || '',
      stream: false,
      options: {
        temperature: 0.7,
        num_predict: 1024,
      },
    });

    try {
      const response = await this._post('/api/generate', body);
      const parsed = JSON.parse(response);

      this.conversationHistory.push({
        role: 'user',
        content: prompt.substring(0, 500),
        timestamp: new Date().toISOString(),
      });
      this.conversationHistory.push({
        role: 'assistant',
        content: parsed.response.substring(0, 500),
        timestamp: new Date().toISOString(),
      });

      // Trim history
      if (this.conversationHistory.length > this.maxHistory * 2) {
        this.conversationHistory = this.conversationHistory.slice(-this.maxHistory * 2);
      }

      return parsed.response;
    } catch (err) {
      console.error(`[Brain] LLM request failed: ${err.message}`);
      return null;
    }
  }

  async decideNextAction(gameState, memory) {
    const { buildPrompt } = require('./prompt');
    const prompt = buildPrompt(gameState, memory);

    const systemPrompt =
      'You are an AI controlling a Minecraft bot. Respond ONLY with valid JSON. ' +
      'Return an object with "thought" (string explaining your reasoning) and ' +
      '"actions" (array of action objects). Each action has "type" (place/dig/move), ' +
      '"x", "y", "z" as numbers, and optionally "block" (string) for place actions. ' +
      'Keep plans small — 1 to 10 actions at a time.';

    const response = await this.generate(prompt, systemPrompt);
    if (!response) return null;

    try {
      // Extract JSON from response (handle markdown code blocks)
      let jsonStr = response;
      const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (jsonMatch) {
        jsonStr = jsonMatch[1].trim();
      }
      // Try to find JSON object in response
      const objMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (objMatch) {
        jsonStr = objMatch[0];
      }
      const parsed = JSON.parse(jsonStr);
      return {
        thought: parsed.thought || 'No reasoning provided',
        actions: Array.isArray(parsed.actions) ? parsed.actions : [],
      };
    } catch (err) {
      console.error(`[Brain] Failed to parse LLM response: ${err.message}`);
      console.error(`[Brain] Raw response: ${response.substring(0, 200)}`);
      return null;
    }
  }

  _post(endpoint, body) {
    return new Promise((resolve, reject) => {
      const parsed = new URL(this.url + endpoint);
      const isHttps = parsed.protocol === 'https:';
      const lib = isHttps ? https : http;

      const req = lib.request(
        {
          hostname: parsed.hostname,
          port: parsed.port,
          path: parsed.pathname,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(body),
          },
          timeout: 120000,
        },
        (res) => {
          let data = '';
          res.on('data', (chunk) => (data += chunk));
          res.on('end', () => {
            if (res.statusCode >= 200 && res.statusCode < 300) {
              resolve(data);
            } else {
              reject(new Error(`HTTP ${res.statusCode}: ${data.substring(0, 200)}`));
            }
          });
        }
      );
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timed out'));
      });
      req.write(body);
      req.end();
    });
  }

  getHistory() {
    return [...this.conversationHistory];
  }
}

module.exports = LLMBrain;
