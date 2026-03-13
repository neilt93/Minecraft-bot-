function buildPrompt(gameState, memoryContext) {
  const inventoryStr = gameState.inventory
    .map(i => `${i.name} x${i.count}`)
    .join(', ') || 'empty';

  const nearbyStr = gameState.nearbyBlocks
    .map(b => `${b.name} at (${b.position.x},${b.position.y},${b.position.z})`)
    .join('\n  ') || 'nothing notable';

  const entitiesStr = gameState.nearbyEntities
    .map(e => `${e.name} (${e.type}) ${e.distance} blocks away`)
    .join('\n  ') || 'none';

  let memoryStr = 'No previous builds.';
  if (memoryContext && memoryContext.length > 0) {
    memoryStr = memoryContext
      .map(m => `- ${m.label}: ${m.summary} (${m.actionCount} actions, success: ${m.success})`)
      .join('\n');
  }

  const prompt = `
CURRENT GAME STATE:
  Position: (${gameState.position.x}, ${gameState.position.y}, ${gameState.position.z})
  Health: ${gameState.health}/20
  Food: ${gameState.food}/20
  Inventory: ${inventoryStr}

NEARBY BLOCKS:
  ${nearbyStr}

NEARBY ENTITIES:
  ${entitiesStr}

LAST ACTION: ${gameState.lastAction || 'none'}

BUILD GOAL: ${gameState.buildGoal || 'explore and build whatever feels right'}

PAST EXPERIENCE:
${memoryStr}

Based on the current state, decide what to do next. Consider:
1. Your current goal
2. What materials you have
3. What's around you
4. What you've built before

Respond with JSON containing "thought" and "actions".
`.trim();

  return prompt;
}

function buildReflectionPrompt(actions, results) {
  const summary = results.map((r, i) => {
    const a = r.action;
    const status = r.result.success ? 'SUCCESS' : `FAILED: ${r.result.error}`;
    return `  ${i + 1}. ${a.type} ${a.block || ''} at (${a.x},${a.y},${a.z}) — ${status}`;
  }).join('\n');

  return `
You just executed these actions:
${summary}

Reflect on what happened. Did the plan work? What should you do differently next time?
Respond with JSON: { "reflection": "your thoughts", "lesson": "one-line takeaway", "success": true/false }
`.trim();
}

module.exports = { buildPrompt, buildReflectionPrompt };
