const fs = require('fs');
const path = require('path');

const CHECKPOINT_DIR = path.join(__dirname, '..', 'checkpoints');

class Observer {
  constructor(bot) {
    this.bot = bot;
    this.state = {
      position: { x: 0, y: 0, z: 0 },
      health: 20,
      food: 20,
      inventory: [],
      nearbyBlocks: [],
      nearbyEntities: [],
      lastAction: null,
      buildGoal: null,
      tick: 0,
      timestamp: null,
    };
  }

  captureState() {
    const bot = this.bot;
    if (!bot.entity) return this.state;

    this.state.position = {
      x: Math.floor(bot.entity.position.x),
      y: Math.floor(bot.entity.position.y),
      z: Math.floor(bot.entity.position.z),
    };
    this.state.health = bot.health;
    this.state.food = bot.food;
    this.state.inventory = this._getInventory();
    this.state.nearbyBlocks = this._getNearbyBlocks(8);
    this.state.nearbyEntities = this._getNearbyEntities(16);
    this.state.tick++;
    this.state.timestamp = new Date().toISOString();

    return { ...this.state };
  }

  _getInventory() {
    const items = [];
    for (const item of this.bot.inventory.items()) {
      items.push({
        name: item.name,
        count: item.count,
        slot: item.slot,
      });
    }
    return items;
  }

  _getNearbyBlocks(radius) {
    const bot = this.bot;
    const pos = bot.entity.position;
    const blocks = [];
    const seen = new Set();

    for (let dx = -radius; dx <= radius; dx++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const block = bot.blockAt(pos.offset(dx, dy, dz));
          if (block && block.name !== 'air') {
            const key = block.name;
            if (!seen.has(key)) {
              seen.add(key);
              blocks.push({
                name: block.name,
                position: {
                  x: Math.floor(pos.x + dx),
                  y: Math.floor(pos.y + dy),
                  z: Math.floor(pos.z + dz),
                },
              });
            }
            // Keep unique block types but also first 50 positions
            if (blocks.length >= 50) return blocks;
          }
        }
      }
    }
    return blocks;
  }

  _getNearbyEntities(radius) {
    const entities = [];
    for (const entity of Object.values(this.bot.entities)) {
      if (entity === this.bot.entity) continue;
      const dist = entity.position.distanceTo(this.bot.entity.position);
      if (dist <= radius) {
        entities.push({
          type: entity.type,
          name: entity.name || entity.username || entity.displayName || 'unknown',
          position: {
            x: Math.floor(entity.position.x),
            y: Math.floor(entity.position.y),
            z: Math.floor(entity.position.z),
          },
          distance: Math.floor(dist),
        });
      }
    }
    return entities;
  }

  setLastAction(action) {
    this.state.lastAction = action;
  }

  setBuildGoal(goal) {
    this.state.buildGoal = goal;
  }

  saveCheckpoint(label) {
    if (!fs.existsSync(CHECKPOINT_DIR)) {
      fs.mkdirSync(CHECKPOINT_DIR, { recursive: true });
    }
    const filename = `checkpoint_${Date.now()}_${label || 'auto'}.json`;
    const filepath = path.join(CHECKPOINT_DIR, filename);
    const data = {
      state: this.captureState(),
      label,
      savedAt: new Date().toISOString(),
    };
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    console.log(`[Observer] Checkpoint saved: ${filename}`);
    return filepath;
  }

  loadLatestCheckpoint() {
    if (!fs.existsSync(CHECKPOINT_DIR)) return null;
    const files = fs.readdirSync(CHECKPOINT_DIR)
      .filter(f => f.startsWith('checkpoint_') && f.endsWith('.json'))
      .sort()
      .reverse();
    if (files.length === 0) return null;
    const data = JSON.parse(fs.readFileSync(path.join(CHECKPOINT_DIR, files[0]), 'utf-8'));
    console.log(`[Observer] Loaded checkpoint: ${files[0]}`);
    return data;
  }
}

module.exports = Observer;
