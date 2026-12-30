#!/usr/bin/env node
/**
 * Refreshes public/data/leaderboard.json with HKT timestamp (and live Artificial Analysis data when API key or endpoint is available).
 */
import fs from 'node:fs';
import path from 'node:path';

const LEADERBOARD_PATH = path.resolve(process.cwd(), 'public/data/leaderboard.json');

function formatHKT(date = new Date()) {
  const hkt = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const dd = String(hkt.getUTCDate()).padStart(2, '0');
  const mm = String(hkt.getUTCMonth() + 1).padStart(2, '0');
  const hh = String(hkt.getUTCHours()).padStart(2, '0');
  const min = String(hkt.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min} HKT`;
}

async function main() {
  const current = fs.existsSync(LEADERBOARD_PATH)
    ? JSON.parse(fs.readFileSync(LEADERBOARD_PATH, 'utf-8'))
    : {
        source: 'Artificial Analysis',
        sourceUrl: 'https://artificialanalysis.ai/leaderboards/models',
        maxScore: 70,
        models: [],
      };

  const apiKey = process.env.ARTIFICIAL_ANALYSIS_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch('https://artificialanalysis.ai/api/v2/data/llms/models', {
        headers: { 'x-api-key': apiKey },
      });
      if (res.ok) {
        const json = await res.json();
        const models = Array.isArray(json?.data) ? json.data : [];
        const targets = [
          { company: 'Anthropic', product: 'Claude', match: /anthropic/i, color: '#d97757' },
          { company: 'OpenAI', product: 'ChatGPT', match: /openai/i, color: '#10a37f' },
          { company: 'Google', product: 'Gemini', match: /google/i, color: '#4285f4' },
          { company: 'Meta', product: 'Muse', match: /meta/i, color: '#0866ff' },
        ];
        const topModels = [];
        for (const t of targets) {
          const candidates = models
            .filter((m) => t.match.test(m.model_creator?.name || '') && typeof m.evaluations?.artificial_analysis_intelligence_index === 'number')
            .sort((a, b) => b.evaluations.artificial_analysis_intelligence_index - a.evaluations.artificial_analysis_intelligence_index);
          if (candidates[0]) {
            topModels.push({
              company: t.company,
              product: t.product,
              model: candidates[0].name,
              score: Number(candidates[0].evaluations.artificial_analysis_intelligence_index.toFixed(1)),
              color: t.color,
            });
          }
        }
        if (topModels.length === 4) {
          topModels.sort((a, b) => b.score - a.score);
          current.models = topModels;
          current.maxScore = Math.max(70, Math.ceil((topModels[0].score + 5) / 10) * 10);
        }
      }
    } catch (err) {
      console.warn('⚠️ Artificial Analysis fetch failed, keeping last snapshot:', err.message);
    }
  }

  current.updatedAtHKT = formatHKT();
  fs.writeFileSync(LEADERBOARD_PATH, JSON.stringify(current, null, 2), 'utf-8');
  console.log(`✅ Leaderboard updated at ${current.updatedAtHKT}`);
}

main();
