const express = require('express');
const path = require('path');
const fs = require('fs');
const config = require('../config');

const app = express();

// Try to import shared state from bot (works when run in same process)
let getSharedState;
try {
  ({ getSharedState } = require('../bot/index'));
} catch (e) {
  // Dashboard running standalone — read from checkpoint files
  getSharedState = () => {
    const checkpointDir = path.join(__dirname, '..', 'checkpoints');
    const memoryFile = path.join(checkpointDir, 'memory.json');
    const buildLogFile = path.join(__dirname, '..', 'logger', 'buildlog.json');

    let memoryData = null;
    let buildLog = [];

    try {
      if (fs.existsSync(memoryFile)) {
        memoryData = JSON.parse(fs.readFileSync(memoryFile, 'utf-8'));
      }
    } catch (e) { /* ignore */ }

    try {
      if (fs.existsSync(buildLogFile)) {
        buildLog = JSON.parse(fs.readFileSync(buildLogFile, 'utf-8'));
      }
    } catch (e) { /* ignore */ }

    // Find latest checkpoint
    let latestCheckpoint = null;
    try {
      if (fs.existsSync(checkpointDir)) {
        const files = fs.readdirSync(checkpointDir)
          .filter(f => f.startsWith('checkpoint_') && f.endsWith('.json'))
          .sort().reverse();
        if (files.length > 0) {
          latestCheckpoint = JSON.parse(fs.readFileSync(path.join(checkpointDir, files[0]), 'utf-8'));
        }
      }
    } catch (e) { /* ignore */ }

    return {
      status: 'standalone-dashboard',
      gameState: latestCheckpoint ? latestCheckpoint.state : null,
      memoryStats: memoryData ? {
        totalBuilds: (memoryData.builds || []).length,
        successfulBuilds: (memoryData.builds || []).filter(b => b.success).length,
        totalReflections: (memoryData.reflections || []).length,
      } : null,
      buildLog: buildLog.slice(-20),
      lastThought: memoryData && memoryData.builds && memoryData.builds.length > 0
        ? memoryData.builds[memoryData.builds.length - 1].thought
        : null,
    };
  };
}

// API endpoint
app.get('/state', (req, res) => {
  res.json(getSharedState());
});

// Latest screenshot
app.get('/screenshot', (req, res) => {
  const screenshotDir = path.join(__dirname, '..', 'logger', 'screenshots');
  if (!fs.existsSync(screenshotDir)) {
    return res.status(404).send('No screenshots');
  }
  const files = fs.readdirSync(screenshotDir)
    .filter(f => f.endsWith('.png'))
    .sort().reverse();
  if (files.length === 0) {
    return res.status(404).send('No screenshots');
  }
  res.sendFile(path.join(screenshotDir, files[0]));
});

// Serve dashboard HTML
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'dashboard.html'));
});

app.listen(config.dashboard.port, () => {
  console.log(`[Dashboard] Running at http://localhost:${config.dashboard.port}`);
});
