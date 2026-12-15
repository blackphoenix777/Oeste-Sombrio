import { diceToLevel, skillDice } from "./skill-progression.js";

export function applyShortRest(currentFatigue) {
  return Math.max(0, (currentFatigue || 0) - 1);
}

export function applyLongRest(currentFatigue) {
  return 0;
}

/**
 * Extrai o nível (quantidade de passos de dado) de uma perícia a partir de um objeto de ficha
 * sem acessar o DOM.
 */
export function getSkillLevelFromSheetData(sheetData, skillPrefix) {
  if (!sheetData || typeof sheetData !== "object" || !skillPrefix) return 0;
  return diceToLevel(skillDice(sheetData, skillPrefix));
}

export function getMisticismoLevel(sheetData) {
  if (sheetData && typeof sheetData === "object") {
    return getSkillLevelFromSheetData(sheetData, "pericia-misticismo");
  }
  if (typeof document === "undefined") return 0;
  var checkboxes = document.querySelectorAll("input[name^='pericia-misticismo-']:checked");
  if (!checkboxes || checkboxes.length === 0) return 0;

  var diceArray = [];
  checkboxes.forEach(function (cb) {
    if (cb.classList.contains("die-checkbox")) diceArray.push(cb.value);
  });

  return diceToLevel(diceArray);
}

export function getAtletismoLevel(sheetData) {
  if (sheetData && typeof sheetData === "object") {
    return getSkillLevelFromSheetData(sheetData, "pericia-atletismo");
  }
  if (typeof document === "undefined") return 0;
  var checkboxes = document.querySelectorAll("input[name^='pericia-atletismo-']:checked");
  if (!checkboxes || checkboxes.length === 0) return 0;

  var diceArray = [];
  checkboxes.forEach(function (cb) {
    if (cb.classList.contains("die-checkbox")) diceArray.push(cb.value);
  });

  return diceToLevel(diceArray);
}

export function calculateRemMax(nivel, sheetData) {
  var n = parseInt(String(nivel || 0), 10);
  if (isNaN(n)) n = 0;
  var misticismo = getMisticismoLevel(sheetData);
  return Math.floor(n / 2) + misticismo;
}
