const effortDice = [null, "d4", "d6", "d8", "d10", "d12"];

function validValues(values) {
  return Array.isArray(values) && Array.from(values).every(v => Number.isSafeInteger(v) && v > 0);
}

export function calculateMeleeEffort(values) {
  if (!validValues(values)) {
    return { valid: false, reason: "Valores do 6B inválidos." };
  }
  const effort = Math.max(0, values.length - 1);
  const stage = Math.min(effort, effortDice.length - 1);
  return { valid: true, values: values.slice(), effort, stage,
    die: effortDice[stage], explodes: false };
}

export function previewMeleeSelection(pool, indices, eligibleForEffort = false) {
  if (!pool || !Array.isArray(pool.results) || !Array.isArray(pool.unavailable)) {
    return { valid: false, reason: "O 6B deste ataque está indisponível." };
  }
  if (!Array.isArray(indices) || new Set(indices).size !== indices.length ||
      !Array.from(indices).every(i => Number.isInteger(i) && i >= 0 && i < pool.results.length &&
        !pool.unavailable.includes(i))) {
    return { valid: false, reason: "Selecione câmaras distintas e disponíveis." };
  }
  const values = indices.map(i => pool.results[i]);
  if (!validValues(values)) return { valid: false, reason: "Valores do 6B inválidos." };
  return { valid: true, values, bonus: values.reduce((sum, value) => sum + value, 0),
    effortPreview: eligibleForEffort && pool.source === "ficha" ? calculateMeleeEffort(values) : null, mode: "corpo_a_corpo",
    source: pool.source, room: pool.room, actor: pool.actor, version: pool.version, indices: indices.slice() };
}

export function supportsMeleeEffort(info, slot) {
  return slot === "corpo_a_corpo" && info?.kind === "player" && !info.isOfficialMonster;
}

// As fichas completas usam o mesmo contrato de seleção e consumo do 6B.
export function usesMeleeSelection(info, slot) {
  return slot === "corpo_a_corpo" && !!info && info.effectiveMode === "full_sheet" &&
    !info.isOfficialMonster && ["player", "npc_human", "npc_veteran"].includes(info.kind);
}

export function rollMeleeEffort(values, rollDie) {
  const effort = calculateMeleeEffort(values);
  if (!effort.valid) throw new RangeError(effort.reason);
  return { ...effort, total: effort.die ? rollDie(effort.die) : 0 };
}
