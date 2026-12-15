/**
 * Perícias — renderização e rolagem
 */
import { OS } from "./app.js";

import { canonicalSkill, levelToDice } from "./rules/skill-progression.js";

function appendDice(cell, key, die, title) {
  const primary = OS.createDieCell(key, die);
  cell.appendChild(primary);
  if (die !== "d12") {
    primary.addEventListener("change", e => {
      if (e.target.checked && OS.$(key + "-d12-2").checked) {
        e.target.checked = false;
        OS.showToast?.("Desmarque ×2 antes de trocar os dados.", "error");
      }
    });
    return;
  }
  const label = document.createElement("label");
  label.className = "skill-second";
  const extra = document.createElement("input");
  extra.type = "checkbox";
  extra.id = extra.name = key + "-d12-2";
  extra.value = "d12";
  extra.className = "die-checkbox";
  label.title = "Segundo d12 de " + title;
  extra.setAttribute("aria-label", label.title);
  label.append(extra, "×2");
  cell.appendChild(label);
  cell.classList.add("skill-pair");
  cell.addEventListener("change", (event) => {
    const dice = OS.getSelectedDice(cell.closest(".skill-row"));
    if (extra.checked && dice.join() !== "d12,d12") {
      event.target.checked = !event.target.checked;
      OS.showToast?.("Marque somente o primeiro d12 antes de escolher ×2.", "error");
    }
  });
}

OS.canSetSkillLevel = function (key, level) {
  const row = document.querySelector('.skill-row[data-skill-key="' + CSS.escape(key) + '"]');
  return !!row && Number.isInteger(level) && level >= 0 && level <= 10 &&
    canonicalSkill(OS.getSelectedDice(row)) &&
    [...OS.DICE, "d12-2"].every(slot => row.contains(OS.$(key + "-" + slot)));
};

OS.writeSkillLevel = function (key, level) {
  const dice = levelToDice(level);
  for (const face of OS.DICE) OS.$(key + "-" + face).checked = dice.includes(face);
  OS.$(key + "-d12-2").checked = level === 10;
};

OS.buildSkillRow = function (skill, prefix) {
    var row = document.createElement("div");
    row.className = prefix === "combate" ? "combate-skill-row" : "skill-row";
    row.setAttribute("data-skill-key", prefix + "-" + skill.id);

    if (prefix === "combate") {
      row.className = "skill-row combate-skill-row";
      var nameEl = document.createElement("div");
      nameEl.className = "skill-name skill-name-wrap";

      var titleEl = document.createElement("span");
      titleEl.className = "skill-title";
      titleEl.textContent = skill.name;
      nameEl.appendChild(titleEl);

      var resultEl = document.createElement("span");
      resultEl.className = "roll-result";
      resultEl.id = "combate-" + skill.id + "-roll-result";
      resultEl.setAttribute("data-roll-key", "combate-" + skill.id);
      resultEl.setAttribute("aria-live", "polite");
      resultEl.hidden = true;
      resultEl.setAttribute("hidden", "");
      resultEl.textContent = "";
      if (typeof MutationObserver !== "undefined") {
        var obs = new MutationObserver(function () {
          var hasTxt = !!(resultEl.textContent && resultEl.textContent.trim());
          if (hasTxt) {
            resultEl.hidden = false;
            resultEl.removeAttribute("hidden");
          } else {
            resultEl.hidden = true;
            resultEl.setAttribute("hidden", "");
          }
        });
        obs.observe(resultEl, { childList: true, characterData: true, subtree: true });
      }
      nameEl.appendChild(resultEl);

      var weaponInput = document.createElement("input");
      weaponInput.type = "hidden";
      weaponInput.className = "weapon-line";
      weaponInput.id = skill.id + "-arma";
      weaponInput.name = skill.id + "-arma";
      weaponInput.setAttribute("autocomplete", "off");

      var left = document.createElement("div");
      left.className = "combat-left";
      left.appendChild(nameEl);
      left.appendChild(weaponInput);
      row.appendChild(left);

      var groupName = "combate-" + skill.id;
      OS.DICE.forEach(function (die) {
        var cell = document.createElement("div");
        cell.className = "die-cell";
        appendDice(cell, groupName, die, skill.name);
        row.appendChild(cell);
      });

      var equipList = document.createElement("div");
      equipList.className = "inv-item-list ficha-equip-list combat-slot-equip-list";
      equipList.id = "ficha-equip-" + skill.id;
      equipList.setAttribute("data-combat-slot", skill.id);
      row.appendChild(equipList);

      return row;
    }

    var nameWrap = document.createElement("div");
    nameWrap.className =
      "skill-name skill-name-wrap" + (skill.classSkill ? " class-skill" : "");

    var nameSpan = document.createElement("span");
    nameSpan.className = "skill-title";
    nameSpan.textContent = skill.name;
    nameWrap.appendChild(nameSpan);

    var rollBtnSkill = document.createElement("button");
    rollBtnSkill.type = "button";
    rollBtnSkill.className = "roll-btn";
    rollBtnSkill.setAttribute("aria-label", "Rolar dados de " + skill.name);
    rollBtnSkill.addEventListener("click", function () {
      OS.rollSkillDice(row);
    });
    nameWrap.appendChild(rollBtnSkill);

    var resultSkill = document.createElement("span");
    resultSkill.className = "roll-result";
    resultSkill.id = "pericia-" + skill.id + "-roll-result";
    resultSkill.setAttribute("data-roll-key", "pericia-" + skill.id);
    resultSkill.setAttribute("aria-live", "polite");
    resultSkill.textContent = "";
    nameWrap.appendChild(resultSkill);

    row.appendChild(nameWrap);

    var groupName = "pericia-" + skill.id;
    OS.DICE.forEach(function (die) {
      var cell = document.createElement("div");
      cell.className = "die-cell";
      appendDice(cell, groupName, die, skill.name);
      row.appendChild(cell);
    });

    return row;
  };

  OS.renderSkills = function () {
    var list = OS.$("skills-list");
    if (!list) return;
    list.innerHTML = "";
    OS.SKILLS.forEach(function (skill) {
      list.appendChild(OS.buildSkillRow(skill, "pericia"));
    });
  };

  OS.rollSkillDice = function (rowEl) {
    OS.rollRowDice(rowEl, "Perícia");
  };
