/**
 * Regras de progressão de perícias
 * Centraliza a conversão entre nível efetivo e dados
 */

export function levelToDice(effectiveLevel) {
  var level = parseInt(String(effectiveLevel || 0), 10);
  if (isNaN(level) || level < 1) return [];
  
  var dice = [];
  var dieValues = ["d4", "d6", "d8", "d10", "d12"];
  
  // Calcular quantos grupos de 5 níveis completos
  var fullGroups = Math.floor((level - 1) / 5);
  var remainder = ((level - 1) % 5) + 1;
  
  // Adicionar dados para grupos completos (todos d12)
  for (var i = 0; i < fullGroups; i++) {
    dice.push("d12");
  }
  
  // Adicionar dado atual baseado no remainder
  if (remainder > 0) {
    dice.push(dieValues[remainder - 1]);
  }
  
  return dice;
}

export function diceToLevel(diceArray) {
  if (!Array.isArray(diceArray) || diceArray.length === 0) return 0;
  
  var dieValues = { "d4": 1, "d6": 2, "d8": 3, "d10": 4, "d12": 5 };
  var totalLevel = 0;
  
  // Ordenar dados do maior para o menor para processar corretamente
  var sortedDice = diceArray.slice().sort(function(a, b) {
    return (dieValues[b] || 0) - (dieValues[a] || 0);
  });
  
  sortedDice.forEach(function(die) {
    var value = dieValues[die];
    if (value) {
      totalLevel += value;
    }
  });
  
  return totalLevel;
}

export function getNextLevel(currentLevel) {
  var level = parseInt(String(currentLevel || 0), 10);
  if (isNaN(level) || level < 1) return 1;
  return level + 1;
}

export function getEvolutionCost(targetLevel) {
  var level = parseInt(String(targetLevel || 0), 10);
  if (isNaN(level) || level < 1) return 1;
  
  // Níveis 1-5: 1 ponto
  if (level <= 5) return 1;
  // Níveis 6-10: 2 pontos
  if (level <= 10) return 2;
  // Nível 11+: 3 pontos
  return 3;
}

export function formatDiceDisplay(diceArray) {
  if (!Array.isArray(diceArray) || diceArray.length === 0) return "";
  return diceArray.join(" + ");
}

// RET-01. Duas ocorrências físicas, sem persistir um total paralelo.
const faces = ["d4", "d6", "d8", "d10", "d12"];
const stamp = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function conflict(key) {
  throw new Error("Perícia em conflito (" + key + "). Reabra a ficha e confira os dados antes de salvar.");
}

export function skillDice(data, key) {
  const dice = faces.filter(die => {
    const value = data[key + "-" + die];
    if (value !== undefined && ![true, false, "true", "false"].includes(value)) conflict(key);
    return value === true || value === "true";
  });
  const second = data[key + "-d12-2"];
  if (second !== undefined && typeof second !== "boolean") conflict(key);
  if (second) {
    if (dice.join() !== "d12" || data[key + "-d12"] !== true) conflict(key);
    dice.push("d12");
  }
  const legacy = String(data[key] ?? "").trim().toLowerCase();
  if (faces.includes(legacy)) {
    if (dice.length ? dice.join() !== legacy : key + "-" + legacy in data) conflict(key);
    if (!dice.length) dice.push(legacy);
  }
  return dice;
}

export function skillKeys(...states) {
  const result = new Set();
  for (const state of states) {
    for (const field of Object.keys(state)) {
      const match = field.match(/^((?:pericia|combate)-[a-z-]+)-(?:d(?:4|6|8|10|12|12-2)|ret01)$/);
      if (match) result.add(match[1]);
    }
  }
  return result;
}

// O selo afere a versão da ocorrência, nunca o nível nem a autoridade.
export function validateSkillWrite(next, prev = {}) {
  for (const key of skillKeys(next, prev)) {
    skillDice(next, key);
    const field = key + "-d12-2", token = key + "-ret01";
    const id = next[token], old = prev[token];
    if (!(token in next || token in prev || next[field] || prev[field])) continue;
    if (!stamp.test(id) || typeof next[field] !== "boolean" ||
        (prev[field] && old !== id) ||
        (prev[field] === false && next[field] && old === id) ||
        (old && !next[field] && old !== id)) conflict(key);
  }
}

// Preservar combinações históricas sem convertê-las pela simples soma.
export function canonicalSkill(dice) {
  const level = diceToLevel(dice);
  return level <= 10 && levelToDice(level).sort().join() === dice.slice().sort().join();
}
