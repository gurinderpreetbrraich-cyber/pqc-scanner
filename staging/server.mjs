import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {developmentIssuer,readiness,verifier} from "./auth.mjs";

import {privateHandler} from "./private.mjs";
const key = process.env.CLERK_DEVELOPMENT_KEY;
const handlePrivate = privateHandler(verifier(key, process.env.RENDER_EXTERNAL_URL));
// Read public development capabilities only. Never forward session headers.
let cached, expires = 0;
function capabilities(){
  if(Date.now() >= expires){
    expires=Date.now()+30000;
    cached=fetch(developmentIssuer(key)+"/v1/environment",{redirect:"error",signal:AbortSignal.timeout(4000)})
      .then(r=>r.ok?r.json():null).then(readiness).catch(()=>readiness(null));
  }
  return cached;
}
const script = readFileSync("dist/app.js");
const page = readFileSync("index.html");
const send = (res, code, data, type="application/json") => {
  res.writeHead(code, {"Content-Type":type,"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow",
    "X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"strict-origin"});
  res.end(data);
};
createServer(async (req,res)=>{
  const path=req.url.split("?")[0];
  const privateRoute = path==="/workspace" || path.startsWith("/workspace/");
  if(req.method!=="GET" && !(privateRoute && req.method==="POST")) return send(res,405,"{}");
  if(path==="/healthz") return send(res,200,'{"status":"ok","mode":"development"}');
  if(path==="/config") return send(res,200,JSON.stringify({key,ready:await capabilities()}));
  if(path==="/app.js") return send(res,200,script,"text/javascript");
  if(path==="/" || path==="/dashboard") return send(res,200,page,"text/html; charset=utf-8");
  if(!privateRoute && path!=="/session") return send(res,404,"{}");
  const [status,data] = await handlePrivate(req.method,path,req.headers);
  send(res,status,JSON.stringify(data));
}).listen(Number(process.env.PORT || 3000),"0.0.0.0");
