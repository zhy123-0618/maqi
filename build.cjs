// 只用 Node.js 内置模块，把界面、核对规则、演示数据与图标合成可直接双击的本地应用。
const fs = require("node:fs");
const path = require("node:path");
const read = file => fs.readFileSync(path.join(__dirname,file),"utf8").replace(/\r\n/g,"\n").trim();
const demo = {version:1,title:"运动会班服",roster:read("demo/名单.txt"),replies:read("demo/接龙.txt"),decisions:[],demo:true};
const values = {
  CSS:read("src/style.css"), LOGO:read("src/logo.svg"), ART:read("src/jerseys.svg"),
  FAVICON:encodeURIComponent(read("src/logo.svg")),
  ENGINE:read("src/engine.js"),APP:read("src/app.js"),ICONS:read("src/icons.json"),
  DEMO:JSON.stringify(demo).replace(/</g,"\\u003c"),
  LICENSE:read("docs/Lucide-LICENSE.txt").replace(/--/g,"- -")
};
const html = read("src/template.html").replace(/%%([A-Z]+)%%/g,(_,key)=>{
  if(!(key in values)) throw new Error("缺少 "+key); return values[key];
}) + "\n";
fs.writeFileSync(path.join(__dirname,"index.html"),html);
console.log("已合成 index.html（"+Buffer.byteLength(html)+" 字节），可直接离线打开。");
