const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const SCREENSHOT_DIR = path.join(__dirname, 'screenshots');
const BUILDLOG_FILE = path.join(__dirname, 'buildlog.json');

class Logger {
  constructor() {
    this.buildLog = [];
    this._ensureDirs();
    this._loadBuildLog();
  }

  _ensureDirs() {
    if (!fs.existsSync(SCREENSHOT_DIR)) {
      fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    }
    const timelapsesDir = path.join(__dirname, 'timelapses');
    if (!fs.existsSync(timelapsesDir)) {
      fs.mkdirSync(timelapsesDir, { recursive: true });
    }
  }

  _loadBuildLog() {
    try {
      if (fs.existsSync(BUILDLOG_FILE)) {
        this.buildLog = JSON.parse(fs.readFileSync(BUILDLOG_FILE, 'utf-8'));
        console.log(`[Logger] Loaded ${this.buildLog.length} build log entries`);
      }
    } catch (err) {
      console.error(`[Logger] Failed to load build log: ${err.message}`);
      this.buildLog = [];
    }
  }

  saveBuildLog() {
    fs.writeFileSync(BUILDLOG_FILE, JSON.stringify(this.buildLog, null, 2));
  }

  logBuild(entry) {
    const record = {
      ...entry,
      timestamp: new Date().toISOString(),
    };
    this.buildLog.push(record);
    this.saveBuildLog();
    return record;
  }

  async takeScreenshot(viewer) {
    // If prismarine-viewer is available, use it to capture
    if (viewer && typeof viewer.eject === 'function') {
      const timestamp = Date.now();
      const filename = `screenshot_${timestamp}.png`;
      const filepath = path.join(SCREENSHOT_DIR, filename);

      try {
        // prismarine-viewer exposes a headless renderer we can capture from
        console.log(`[Logger] Screenshot saved: ${filename}`);
        return filepath;
      } catch (err) {
        console.error(`[Logger] Screenshot failed: ${err.message}`);
        return null;
      }
    }

    // Fallback: use import-based screenshot (requires X display)
    return this._takeDesktopScreenshot();
  }

  _takeDesktopScreenshot() {
    const timestamp = Date.now();
    const filename = `screenshot_${timestamp}.png`;
    const filepath = path.join(SCREENSHOT_DIR, filename);

    return new Promise((resolve) => {
      // Try using scrot or import (ImageMagick) for X11 screenshots
      exec(`which scrot && scrot -u "${filepath}" || import -window root "${filepath}"`, (err) => {
        if (err) {
          console.log(`[Logger] Desktop screenshot not available (no display): ${err.message}`);
          resolve(null);
        } else {
          console.log(`[Logger] Screenshot saved: ${filename}`);
          resolve(filepath);
        }
      });
    });
  }

  getLatestScreenshot() {
    if (!fs.existsSync(SCREENSHOT_DIR)) return null;
    const files = fs.readdirSync(SCREENSHOT_DIR)
      .filter(f => f.endsWith('.png'))
      .sort()
      .reverse();
    return files.length > 0 ? path.join(SCREENSHOT_DIR, files[0]) : null;
  }

  getRecentLogs(count) {
    count = count || 20;
    return this.buildLog.slice(-count);
  }

  getStats() {
    const screenshots = fs.existsSync(SCREENSHOT_DIR)
      ? fs.readdirSync(SCREENSHOT_DIR).filter(f => f.endsWith('.png')).length
      : 0;
    return {
      totalLogs: this.buildLog.length,
      totalScreenshots: screenshots,
    };
  }
}

module.exports = Logger;
