// Somente laboratório Docker Desktop local, sem publicação de portas.
const fs = require("node:fs");
const {execFileSync} = require("node:child_process");
const endpoint = "npipe:////./pipe/dockerDesktopLinuxEngine";
const name = process.env.BL_COM03_CONTAINER;
if (!/^bl03-[0-9a-f]{8}$/.test(name || "")) throw Error("Informe o container descartável desta operação.");
function docker(args) {
  return execFileSync("docker", ["-H",endpoint,...args], {encoding:"utf8",windowsHide:true}).trim();
}
const [container] = JSON.parse(docker(["inspect",name]));
const [network] = JSON.parse(docker(["network","inspect",name]));
if (container.Config.Labels["os.qa.bl03"] !== name || network.Labels["os.qa.bl03"] !== name ||
    !network.Internal || !container.State.Running || container.Config.Image !== "postgres:17" ||
    container.HostConfig.NetworkMode !== name || Object.keys(container.NetworkSettings.Networks).length !== 1 ||
    Object.keys(container.HostConfig.PortBindings || {}).length || container.Mounts.some(m => m.Type !== "volume" || m.Destination !== "/var/lib/postgresql/data")) {
  throw Error("Identidade ou isolamento do PostgreSQL divergente.");
}
const args = ["-H",endpoint,"exec","-i",container.Id,"psql","-XqAtw","-h","/var/run/postgresql",
  "-U","postgres","-d","com16_teste","-v","ON_ERROR_STOP=1","-v","VERBOSITY=verbose"];
function query(input) {
  return execFileSync("docker",args,{input,encoding:"utf8",windowsHide:true,maxBuffer:16*1024*1024}).trim();
}
if (query("select current_database()='com16_teste' and current_setting('server_version_num')::int between 170000 and 179999 and inet_server_addr() is null and session_user='postgres' and not pg_is_in_recovery()") !== "t") throw Error("Servidor de laboratório inesperado.");
module.exports = {args,query,loadFile(file){return query(fs.readFileSync(file,"utf8"));}};
