const fs = require('fs');
const path = require('path');

const MEMORY_FILE = path.join(__dirname, '..', 'checkpoints', 'memory.json');
const SKILLS_FILE = path.join(__dirname, '..', 'checkpoints', 'skills.json');

class Memory {
  constructor() {
    this.builds = [];
    this.skills = [];
    this.reflections = [];
    this.sessionLog = [];
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(MEMORY_FILE)) {
        const data = JSON.parse(fs.readFileSync(MEMORY_FILE, 'utf-8'));
        this.builds = data.builds || [];
        this.reflections = data.reflections || [];
        this.sessionLog = data.sessionLog || [];
        console.log(`[Memory] Loaded ${this.builds.length} builds, ${this.reflections.length} reflections`);
      }
    } catch (err) {
      console.error(`[Memory] Failed to load memory: ${err.message}`);
    }

    try {
      if (fs.existsSync(SKILLS_FILE)) {
        const data = JSON.parse(fs.readFileSync(SKILLS_FILE, 'utf-8'));
        this.skills = data.skills || [];
        console.log(`[Memory] Loaded ${this.skills.length} skills`);
      }
    } catch (err) {
      console.error(`[Memory] Failed to load skills: ${err.message}`);
    }
  }

  save() {
    const dir = path.dirname(MEMORY_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    fs.writeFileSync(MEMORY_FILE, JSON.stringify({
      builds: this.builds,
      reflections: this.reflections,
      sessionLog: this.sessionLog,
      savedAt: new Date().toISOString(),
    }, null, 2));

    fs.writeFileSync(SKILLS_FILE, JSON.stringify({
      skills: this.skills,
      savedAt: new Date().toISOString(),
    }, null, 2));
  }

  recordBuild(label, actions, results, thought) {
    const successCount = results.filter(r => r.result.success).length;
    const build = {
      id: Date.now(),
      label,
      thought,
      actions,
      actionCount: actions.length,
      successCount,
      success: successCount === actions.length,
      timestamp: new Date().toISOString(),
    };
    this.builds.push(build);

    // Auto-extract skill if fully successful and has 3+ actions
    if (build.success && actions.length >= 3) {
      this._extractSkill(build);
    }

    this.save();
    return build;
  }

  recordReflection(reflection) {
    this.reflections.push({
      ...reflection,
      timestamp: new Date().toISOString(),
    });

    // Keep last 100 reflections
    if (this.reflections.length > 100) {
      this.reflections = this.reflections.slice(-100);
    }

    this.save();
  }

  logSession(entry) {
    this.sessionLog.push({
      ...entry,
      timestamp: new Date().toISOString(),
    });

    // Keep last 500 session entries
    if (this.sessionLog.length > 500) {
      this.sessionLog = this.sessionLog.slice(-500);
    }
  }

  getRelevantMemories(goal, limit) {
    limit = limit || 5;
    // Simple relevance: return most recent successful builds + any matching goal keywords
    const keywords = (goal || '').toLowerCase().split(/\s+/);

    const scored = this.builds.map(b => {
      let score = 0;
      if (b.success) score += 2;
      const text = `${b.label} ${b.thought}`.toLowerCase();
      for (const kw of keywords) {
        if (kw.length > 2 && text.includes(kw)) score += 1;
      }
      return { ...b, relevanceScore: score };
    });

    scored.sort((a, b) => b.relevanceScore - a.relevanceScore || b.id - a.id);
    return scored.slice(0, limit).map(b => ({
      label: b.label,
      summary: b.thought || 'no description',
      actionCount: b.actionCount,
      success: b.success,
    }));
  }

  getSkills() {
    return [...this.skills];
  }

  _extractSkill(build) {
    // Normalize actions relative to first action position for reusability
    if (build.actions.length === 0) return;

    const origin = { x: build.actions[0].x, y: build.actions[0].y, z: build.actions[0].z };
    const relativeActions = build.actions.map(a => ({
      ...a,
      x: a.x - origin.x,
      y: a.y - origin.y,
      z: a.z - origin.z,
    }));

    this.skills.push({
      id: Date.now(),
      label: build.label,
      thought: build.thought,
      actions: relativeActions,
      timestamp: new Date().toISOString(),
    });

    console.log(`[Memory] New skill extracted: ${build.label}`);
  }

  getStats() {
    return {
      totalBuilds: this.builds.length,
      successfulBuilds: this.builds.filter(b => b.success).length,
      totalSkills: this.skills.length,
      totalReflections: this.reflections.length,
      totalActions: this.builds.reduce((sum, b) => sum + b.actionCount, 0),
    };
  }
}

module.exports = Memory;
