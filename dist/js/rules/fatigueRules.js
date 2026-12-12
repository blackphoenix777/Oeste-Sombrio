export function cumulativeSheetPenalty(conditions) {
  return ["fatigado", "envenenado", "doente"].reduce((total, name) => {
    const entry = (conditions || []).find(c => String(c?.nome || c?.name || c?.id || c).trim().toLowerCase() === name);
    return total + (entry ? Math.max(0, parseInt(entry.grau, 10) || 1) : 0);
  }, 0);
}

export function incrementFatigue(current) {
  return Math.min(40, (current || 0) + 1);
}

export function decrementFatigue(current) {
  return Math.max(0, (current || 0) - 1);
}

export function isFatigueMaxed(current) {
  return (current || 0) >= 40;
}

export function calculateFatiguePenalty(chamberValues, fatigueLevel) {
  const result = applyFatigueTo6BRoll(chamberValues, fatigueLevel);
  const highest = Math.max(0, ...(chamberValues || []));
  return { values: result.values, chosenIndex: fatigueLevel > 0 && highest > 0 ? chamberValues.indexOf(highest) : -1 };
}

/**
 * Aplica fadiga aos 6 resultados do 6B.
 * Sempre reduz o maior valor disponível no momento.
 * Em caso de empate, usa o primeiro índice (sentido horário).
 * Dados zerados são ignorados e considerados inutilizados.
 * Não altera o tambor, defesa ou iniciativa.
 */
export function applyFatigueTo6BRoll(results, fatigue, blocked = []) {
  var values = (results || []).map((value, i) => blocked.includes(i) ? 0 : value);
  var remaining = Math.max(0, fatigue || 0);
  var zeroedIndices = [];

  while (remaining > 0) {
    var highestValue = -1;
    var highestIndex = -1;

    for (var i = 0; i < values.length; i++) {
      var val = values[i] || 0;
      // Ignorar dados zerados (inutilizados)
      if (val <= 0) continue;
      // Critério de desempate: primeiro índice com maior valor (sentido horário)
      if (val > highestValue) {
        highestValue = val;
        highestIndex = i;
      }
    }

    if (highestIndex === -1 || highestValue <= 0) break;

    var reduction = Math.min(remaining, highestValue);
    values[highestIndex] = highestValue - reduction;
    remaining -= reduction;

    // Se o dado zerou, marcar como inutilizado
    if (values[highestIndex] === 0 && zeroedIndices.indexOf(highestIndex) === -1) {
      zeroedIndices.push(highestIndex);
    }
  }

  return {
    values: values,
    zeroedIndices: zeroedIndices
  };
}

/** Projeta uma transição sem modificar a rolagem ou registrar dano durante a leitura. */
export function projectFatigueTransition(raw, fatigue, otherPenalty, blocked, absorbed = 0) {
  const paid = Math.min(Math.max(0, absorbed || 0), fatigue);
  const remaining = Math.max(0, fatigue - paid);
  const wounds = applyFatigueTo6BRoll(raw, remaining, blocked).zeroedIndices;
  const effective = applyFatigueTo6BRoll(raw, remaining + otherPenalty, blocked);
  return {
    values: effective.values, wounds,
    damaged: [...blocked, ...wounds].sort((a, b) => a - b),
    absorbed: paid + wounds.reduce((n, i) => n + raw[i], 0),
    temporaryZeros: effective.zeroedIndices.filter(i => !wounds.includes(i)),
    zeroedIndices: effective.zeroedIndices
  };
}

// Nas fichas anteriores, a Defesa ocupava as três últimas posições.
export function distributeEffective6B(values, defenseIndices) {
  const valid = Array.isArray(defenseIndices) && defenseIndices.length === 3 &&
    new Set(defenseIndices).size === 3 && defenseIndices.every(i => Number.isInteger(i) && i >= 0 && i < 6);
  const selected = valid ? defenseIndices : [3, 4, 5];
  const sum = (indices) => indices.reduce((n, i) => n + (Number(values[i]) || 0), 0);
  return { defense: sum(selected), initiative: sum([0,1,2,3,4,5].filter(i => !selected.includes(i))) };
}
