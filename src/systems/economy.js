import { ECONOMY_CONFIG } from '../data/economy.js';

export function createEconomySystem({ onChange } = {}) {
  let money = ECONOMY_CONFIG.startingMoney;
  let kills = 0;
  let pulseTimer = 0;
  const paidEnemyIds = new Set();

  function notify() {
    if (onChange) onChange(money);
  }

  function awardKill(enemyId, amount) {
    if (enemyId === undefined || enemyId === null) return false;
    if (amount <= 0 || paidEnemyIds.has(enemyId)) return false;

    paidEnemyIds.add(enemyId);
    money += amount;
    kills += 1;
    pulseTimer = ECONOMY_CONFIG.moneyPulseDuration;
    notify();
    return true;
  }

  function awardBonus(amount) {
    if (amount <= 0) return false;
    money += amount;
    pulseTimer = ECONOMY_CONFIG.moneyPulseDuration;
    notify();
    return true;
  }

  function spend(amount) {
    if (!Number.isFinite(amount) || amount < 0 || money < amount) return false;
    money -= amount;
    pulseTimer = ECONOMY_CONFIG.moneyPulseDuration;
    notify();
    return true;
  }

  function setMoney(amount) {
    money = Number.isFinite(amount) && amount >= 0 ? Math.floor(amount) : 0;
    pulseTimer = 0;
    notify();
  }

  function resetLevelStats() {
    kills = 0;
    pulseTimer = 0;
    paidEnemyIds.clear();
  }

  function update(dt) {
    if (pulseTimer > 0) {
      pulseTimer = Math.max(0, pulseTimer - dt);
    }
  }

  function reset() {
    money = ECONOMY_CONFIG.startingMoney;
    kills = 0;
    pulseTimer = 0;
    paidEnemyIds.clear();
    notify();
  }

  function getState() {
    return {
      money,
      kills,
      pulsing: pulseTimer > 0,
    };
  }

  return { awardKill, awardBonus, spend, setMoney, resetLevelStats, update, reset, getState };
}
