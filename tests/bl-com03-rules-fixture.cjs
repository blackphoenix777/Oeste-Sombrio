// Carrega as dependências reais nas duas suítes legadas que avaliam scripts sem imports.
const fs = require("node:fs");
const path = require("node:path");
module.exports = ["rules/fatigueRules","rules/vitalityRules","rules/volumeRules","rules/restRules","rules/initiativeRules","rules/effortRules","rules/own6BRules","rules/aimRules","rules/reactionRules","meleeEffort","attackPreparation","attackPreparationUI"].map(name => {
  const source = fs.readFileSync(path.join(__dirname,"../dist/js",name+".js"),"utf8");
  const names = Array.from(source.matchAll(/^export (?:async )?(?:function|const|var|let) (\w+)/gm), m => m[1]);
  return "(() => {\n" + source.replace(/^import [\s\S]*?;\r?\n/gm,"").replace(/^export /gm,"") +
    "\nObject.assign(globalThis,{" + names.join(",") + "});\n})();";
}).join("\n");
