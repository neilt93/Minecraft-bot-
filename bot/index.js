const mineflayer = require('mineflayer');
const { pathfinder } = require('mineflayer-pathfinder');
const config = require('../config');
const Observer = require('./observer');
const Executor = require('./executor');
const LLMBrain = require('../brain/model');
const Memory = require('../brain/memory');
const { buildReflectionPrompt } = require('../brain/prompt');
const Logger = require('../logger/screenshot');

// Shared state exposed for the dashboard
const sharedState = {
  status: 'starting',
  currentGoal: config.bot.buildGoal,
  lastThought: null,
  lastAction: null,
  gameState: null,
  memoryStats: null,
  loggerStats: null,
  loopCount: 0,
  startedAt: new Date().toISOString(),
  errors: [],
};

function getSharedState() {
  return { ...sharedState };
}

async function main() {
  console.log('=== MinecraftAI Bot Starting ===');
  console.log(`Connecting to ${config.mc.host}:${config.mc.port} as ${config.mc.username}`);
  console.log(`LLM: ${config.ollama.model} at ${config.ollama.url}`);
  console.log(`Mode: ${config.bot.mode}`);
  console.log(`Goal: ${config.bot.buildGoal}`);
  console.log('================================\n');

  const bot = mineflayer.createBot({
    host: config.mc.host,
    port: config.mc.port,
    username: config.mc.username,
    version: config.mc.version,
  });

  bot.loadPlugin(pathfinder);

  const observer = new Observer(bot);
  const executor = new Executor(bot, observer);
  const brain = new LLMBrain();
  const memory = new Memory();
  const logger = new Logger();

  // Set goal from config
  observer.setBuildGoal(config.bot.buildGoal);

  // Restore from last checkpoint if available
  const lastCheckpoint = observer.loadLatestCheckpoint();
  if (lastCheckpoint) {
    console.log(`[Bot] Resuming from checkpoint: ${lastCheckpoint.label || 'auto'}`);
    sharedState.status = 'resumed';
    memory.logSession({ event: 'resumed', checkpoint: lastCheckpoint.label });
  }

  // --- Event handlers ---

  bot.once('spawn', () => {
    console.log('[Bot] Spawned in world!');
    sharedState.status = 'running';
    memory.logSession({ event: 'spawned' });

    // Start the main loop
    startAutonomousLoop(bot, observer, executor, brain, memory, logger);

    // Start periodic checkpoint saves
    setInterval(() => {
      observer.saveCheckpoint('auto');
      memory.save();
    }, config.checkpoint.intervalMs);

    // Start periodic screenshots
    setInterval(() => {
      logger.takeScreenshot();
    }, config.screenshot.intervalMs);
  });

  bot.on('health', () => {
    if (bot.health <= 5) {
      console.log(`[Bot] LOW HEALTH: ${bot.health}`);
      memory.logSession({ event: 'low_health', health: bot.health });
    }
  });

  bot.on('death', () => {
    console.log('[Bot] Died! Will respawn...');
    sharedState.status = 'dead';
    memory.logSession({ event: 'death' });
    observer.saveCheckpoint('death');
  });

  bot.on('kicked', (reason) => {
    console.log(`[Bot] Kicked: ${reason}`);
    sharedState.status = 'kicked';
    sharedState.errors.push({ type: 'kicked', reason, time: new Date().toISOString() });
    observer.saveCheckpoint('kicked');
    memory.save();
  });

  bot.on('error', (err) => {
    console.error(`[Bot] Error: ${err.message}`);
    sharedState.errors.push({ type: 'error', message: err.message, time: new Date().toISOString() });
    // Keep only last 50 errors
    if (sharedState.errors.length > 50) {
      sharedState.errors = sharedState.errors.slice(-50);
    }
  });

  bot.on('end', () => {
    console.log('[Bot] Disconnected.');
    sharedState.status = 'disconnected';
    observer.saveCheckpoint('disconnect');
    memory.save();
    logger.saveBuildLog();

    // Attempt reconnect after 10 seconds
    console.log('[Bot] Reconnecting in 10 seconds...');
    setTimeout(() => main(), 10000);
  });
}

async function startAutonomousLoop(bot, observer, executor, brain, memory, logger) {
  const LOOP_DELAY = 5000; // 5 seconds between think cycles
  let running = true;

  bot.on('end', () => { running = false; });

  while (running) {
    try {
      sharedState.loopCount++;

      // 1. Capture current game state
      const gameState = observer.captureState();
      sharedState.gameState = gameState;

      // 2. Get relevant memories for context
      const relevantMemories = memory.getRelevantMemories(gameState.buildGoal);

      // 3. Ask the brain what to do
      console.log(`\n[Loop #${sharedState.loopCount}] Thinking...`);
      const decision = await brain.decideNextAction(gameState, relevantMemories);

      if (!decision || !decision.actions || decision.actions.length === 0) {
        console.log('[Loop] Brain returned no actions, waiting...');
        sharedState.lastThought = decision ? decision.thought : 'No response from LLM';
        await sleep(LOOP_DELAY);
        continue;
      }

      sharedState.lastThought = decision.thought;
      console.log(`[Loop] Thought: ${decision.thought}`);
      console.log(`[Loop] Actions: ${decision.actions.length} planned`);

      // 4. Execute the plan
      const results = await executor.executePlan(decision.actions);

      // 5. Log results
      const successCount = results.filter(r => r.result.success).length;
      sharedState.lastAction = `${successCount}/${results.length} actions succeeded`;
      console.log(`[Loop] Results: ${sharedState.lastAction}`);

      // 6. Record in memory
      const buildLabel = decision.thought.substring(0, 50);
      memory.recordBuild(buildLabel, decision.actions, results, decision.thought);

      logger.logBuild({
        loop: sharedState.loopCount,
        thought: decision.thought,
        actionsPlanned: decision.actions.length,
        actionsSucceeded: successCount,
        position: gameState.position,
      });

      // 7. Reflect on what happened (every 3rd loop to save LLM calls)
      if (sharedState.loopCount % 3 === 0) {
        const reflectionPrompt = buildReflectionPrompt(decision.actions, results);
        const reflectionResponse = await brain.generate(reflectionPrompt,
          'You are reflecting on your Minecraft building experience. Respond with JSON: { "reflection": "...", "lesson": "...", "success": true/false }'
        );
        if (reflectionResponse) {
          try {
            const jsonMatch = reflectionResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              const reflection = JSON.parse(jsonMatch[0]);
              memory.recordReflection(reflection);
              console.log(`[Loop] Reflection: ${reflection.lesson || 'none'}`);
            }
          } catch (e) {
            // Reflection parsing failed, not critical
          }
        }
      }

      // Update shared stats
      sharedState.memoryStats = memory.getStats();
      sharedState.loggerStats = logger.getStats();

    } catch (err) {
      console.error(`[Loop] Error: ${err.message}`);
      sharedState.errors.push({ type: 'loop_error', message: err.message, time: new Date().toISOString() });
      memory.logSession({ event: 'loop_error', error: err.message });
    }

    await sleep(LOOP_DELAY);
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Start the bot
main().catch(err => {
  console.error(`[Fatal] ${err.message}`);
  process.exit(1);
});

module.exports = { getSharedState };
