# MinecraftAI

An autonomous AI-powered Minecraft bot that explores, builds, and learns using a local LLM (Ollama).

## Architecture

```
bot/index.js       → Main loop: spawn → observe → think → act → reflect → repeat
bot/observer.js    → Captures game state (position, inventory, blocks, entities)
bot/executor.js    → Executes actions (place, dig, move) with pathfinding
brain/model.js     → Sends state to Ollama, parses structured action plans
brain/prompt.js    → Builds context-aware prompts for the LLM
brain/memory.js    → Persists builds, skills, and reflections to disk
logger/            → Screenshots, build logs, timelapse compilation
server/            → Live dashboard showing bot thoughts and actions
```

## Quick Start

### Prerequisites
- Node.js 18+
- A Minecraft Java Edition server (1.20.4) running on localhost:25565
- Ollama with llama3 pulled (`ollama pull llama3`)

### Setup

```bash
# Install dependencies
npm install

# Copy and edit config
cp .env.example .env
# Edit .env with your server details and Ollama URL

# Start the bot
npm start

# In a separate terminal, start the dashboard
npm run dashboard
# Open http://localhost:3000
```

### Using RunPod for the LLM

```bash
# On your RunPod instance:
ollama serve
ollama pull llama3

# In .env:
OLLAMA_URL=http://YOUR_RUNPOD_IP:11434
```

## How It Works

1. **Observe** — Bot captures its position, inventory, nearby blocks/entities into a JSON state object
2. **Think** — State is sent to the LLM which returns a thought + action plan (place/dig/move)
3. **Act** — Actions are executed sequentially in-game
4. **Reflect** — Every 3 loops, the bot reflects on what worked and extracts lessons
5. **Remember** — Successful build sequences are saved as reusable "skills"
6. **Checkpoint** — Full state is saved to disk periodically for crash recovery

## Stateful Features

- **Checkpoints**: Auto-saved every 5 minutes (configurable). Bot resumes from last checkpoint on restart.
- **Memory**: All builds, reflections, and skills persist in `checkpoints/memory.json` and `checkpoints/skills.json`
- **Build log**: Every action is logged to `logger/buildlog.json`
- **Auto-reconnect**: Bot reconnects automatically if kicked or disconnected
- **Skill extraction**: Successful 3+ action sequences are normalized and saved as reusable building patterns

## The Viral Experiment

```bash
# Set this in .env:
BUILD_GOAL="You are an AI exploring Minecraft for the first time. Build whatever feels right. You have unlimited time."

# Start and let it run for 8 hours
npm start
```

Then compile the timelapse:
```bash
npm run timelapse
```

## Dashboard

The dashboard shows real-time:
- Bot status, position, health
- Current thought process and reasoning
- Build history with success rates
- Memory/skill statistics
- Latest screenshot feed
- Error log
