// Uma posição gasta ou zerada por fadiga ainda pode receber uma ferida física.
export function eligibleDamageIndices(count, damaged) {
  return Array.from({ length: count }, (_, i) => i).filter(i => !damaged.includes(i));
}

export function validateDamageChoice(count, damaged, points, indices) {
  if (!Number.isSafeInteger(points) || points < 1) return { ok: false, errorCode: "22023", reason: "INVALID_DAMAGE_POINTS" };
  const eligible = eligibleDamageIndices(count, damaged);
  if (!eligible.length) return { ok: false, errorCode: "55000", reason: "ALL_CHAMBERS_DAMAGED" };
  const requiredChoices = Math.min(points, eligible.length);
  if (!Array.isArray(indices) || indices.length !== requiredChoices)
    return { ok: false, errorCode: "22023", reason: "DEFENDER_CHOICE_COUNT_MISMATCH", requiredChoices };
  if (new Set(indices).size !== indices.length || !Array.from(indices).every(i => eligible.includes(i)))
    return { ok: false, errorCode: "22023", reason: "INVALID_DEFENDER_DAMAGE_CHOICE" };
  return { ok: true, indices: indices.slice() };
}

export function consumedSheetIndices(data, damaged = data.damagedChambers || []) {
  const zeroed = data.fatigueZeroedChambers || [];
  const used = data.usedChambers || [];
  return used.filter(i => (!damaged.includes(i) && !zeroed.includes(i)) || data.consumedChambers?.includes(i));
}

export function changeSheetWound(data, count, operation, index) {
  const damaged = data.damagedChambers || [];
  if (!Number.isInteger(index) || index < 0 || index >= count) return null;
  let next;
  if (operation === "APPLY_DAMAGE" && validateDamageChoice(count, damaged, 1, [index]).ok) {
    next = [...damaged, index].sort((a, b) => a - b);
  } else if (operation === "HEAL_DAMAGE" && damaged.includes(index)) {
    next = damaged.filter(i => i !== index);
  } else return null;
  const consumed = consumedSheetIndices(data);
  const used = [...new Set([...consumed, ...next, ...(data.fatigueZeroedChambers || [])])].sort((a, b) => a - b);
  return { damagedChambers: next, consumedChambers: consumed, usedChambers: used };
}
