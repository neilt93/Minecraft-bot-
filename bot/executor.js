const { Vec3 } = require('vec3');

class Executor {
  constructor(bot, observer) {
    this.bot = bot;
    this.observer = observer;
    this.actionQueue = [];
    this.busy = false;
  }

  async placeBlock(x, y, z, blockName) {
    const bot = this.bot;
    const targetPos = new Vec3(x, y, z);

    // Find the block in inventory
    const item = bot.inventory.items().find(i => i.name === blockName);
    if (!item) {
      const msg = `[Executor] No ${blockName} in inventory`;
      console.log(msg);
      this.observer.setLastAction(msg);
      return { success: false, error: msg };
    }

    try {
      await bot.equip(item, 'hand');

      // Find adjacent block to place against
      const referenceBlock = this._findReferenceBlock(targetPos);
      if (!referenceBlock) {
        const msg = `[Executor] No adjacent block to place against at ${x},${y},${z}`;
        console.log(msg);
        this.observer.setLastAction(msg);
        return { success: false, error: msg };
      }

      const faceVector = targetPos.minus(referenceBlock.position);
      await bot.placeBlock(referenceBlock, faceVector);

      const msg = `placed ${blockName} at ${x},${y},${z}`;
      console.log(`[Executor] ${msg}`);
      this.observer.setLastAction(msg);
      return { success: true, action: msg };
    } catch (err) {
      const msg = `failed to place ${blockName} at ${x},${y},${z}: ${err.message}`;
      console.log(`[Executor] ${msg}`);
      this.observer.setLastAction(msg);
      return { success: false, error: msg };
    }
  }

  async digBlock(x, y, z) {
    const bot = this.bot;
    const targetPos = new Vec3(x, y, z);

    try {
      const block = bot.blockAt(targetPos);
      if (!block || block.name === 'air') {
        const msg = `no block to dig at ${x},${y},${z}`;
        this.observer.setLastAction(msg);
        return { success: false, error: msg };
      }

      await bot.dig(block);
      const msg = `dug ${block.name} at ${x},${y},${z}`;
      console.log(`[Executor] ${msg}`);
      this.observer.setLastAction(msg);
      return { success: true, action: msg };
    } catch (err) {
      const msg = `failed to dig at ${x},${y},${z}: ${err.message}`;
      console.log(`[Executor] ${msg}`);
      this.observer.setLastAction(msg);
      return { success: false, error: msg };
    }
  }

  async moveTo(x, y, z) {
    const bot = this.bot;
    const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');

    if (!bot.pathfinder) {
      bot.loadPlugin(pathfinder);
    }

    const mcData = require('minecraft-data')(bot.version);
    const movements = new Movements(bot, mcData);
    bot.pathfinder.setMovements(movements);

    try {
      const goal = new goals.GoalNear(x, y, z, 1);
      await bot.pathfinder.goto(goal);
      const msg = `moved to ${x},${y},${z}`;
      console.log(`[Executor] ${msg}`);
      this.observer.setLastAction(msg);
      return { success: true, action: msg };
    } catch (err) {
      const msg = `failed to move to ${x},${y},${z}: ${err.message}`;
      console.log(`[Executor] ${msg}`);
      this.observer.setLastAction(msg);
      return { success: false, error: msg };
    }
  }

  async executePlan(actions) {
    const results = [];
    for (const action of actions) {
      let result;
      switch (action.type) {
        case 'place':
          result = await this.placeBlock(action.x, action.y, action.z, action.block);
          break;
        case 'dig':
          result = await this.digBlock(action.x, action.y, action.z);
          break;
        case 'move':
          result = await this.moveTo(action.x, action.y, action.z);
          break;
        default:
          result = { success: false, error: `unknown action type: ${action.type}` };
      }
      results.push({ action, result });

      // Small delay between actions to not overload
      await this._sleep(250);
    }
    return results;
  }

  _findReferenceBlock(targetPos) {
    const offsets = [
      new Vec3(0, -1, 0), // below
      new Vec3(0, 1, 0),  // above
      new Vec3(1, 0, 0),
      new Vec3(-1, 0, 0),
      new Vec3(0, 0, 1),
      new Vec3(0, 0, -1),
    ];
    for (const offset of offsets) {
      const pos = targetPos.plus(offset);
      const block = this.bot.blockAt(pos);
      if (block && block.name !== 'air') {
        return block;
      }
    }
    return null;
  }

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = Executor;
