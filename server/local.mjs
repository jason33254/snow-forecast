// Local equivalent of the Worker for the static site on port 3100.
import {createServer} from "node:http";
import maps from "./maps.mjs";
const origin = process.env.SITE_ORIGIN || "http://127.0.0.1:3100";
createServer(async (req,res)=>{
  try {
    const {method,headers} = req;
    const body = method==="POST" ? req : undefined;
    const result = await maps.fetch(new Request("http://127.0.0.1:8787"+req.url,
      {method,headers,body,duplex:"half"}),{SITE_ORIGIN:origin});
    res.writeHead(result.status,Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch { res.writeHead(400).end(); }
}).listen(8787,"127.0.0.1");
