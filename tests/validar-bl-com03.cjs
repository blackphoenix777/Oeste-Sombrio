// Executar somente com autorização sobre uma cópia local descartável preparada com os 28 contratos.
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const pg = require("./bl-com03-postgres.cjs");
function execute(bin,args) {
  execFileSync(bin,args,{cwd:root,stdio:"inherit",windowsHide:true});
}
const baseline = pg.query(
  "select current_database()='com16_teste' and current_setting('server_version_num')::int between 170000 and 179999 and "+
  "(select count(*)=28 from supabase_migrations.schema_migrations) and to_regclass('com13_integridade.recibos_6b_ficha') is null "+
  "and to_regclass('public.mesa_6b_instancia') is not null");
if (baseline!=="t") throw Error("É necessária a base PostgreSQL 17 descartável com 28 migrações, antes das propostas.");
for (const file of ["database/com16-fadiga-dano/02-proposta-6b-individual.sql","database/com17-selecao-atacante-alvo/02-proposta-fadiga-instancia.sql"]) {
  pg.loadFile(path.join(root,file));
}
for (const file of ["com15-melee-effort.cjs","com16-vitalidade.cjs","com16-integridade-pg17.cjs",
  "com17-attack-preparation.cjs","xerife-6b-xer06-instance-combat.cjs","com05-com06-initiative-budget.cjs","com13-progressive-aim-ui.cjs"]) {
  execute(process.execPath,[path.join("tests",file)]);
}
