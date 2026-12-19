// 用有人工核对结果的模拟数据检验“合计等于名单人数就可以发给商家”的假设。
const fs = require("node:fs");
const path = require("node:path");
const countLines = require("./count-lines.cjs");
const load = name => fs.readFileSync(path.join(__dirname,"../..","demo",name+".txt"),"utf8").trim();
const people = load("名单").split(/\r?\n/).length;
const draft = countLines(load("接龙"));
const verified = {S:3, M:2, L:4, XL:2, "2XL":1};
const count = Object.values(draft).reduce((sum,n)=>sum+n,0);
console.log("名单人数",people,"逐行合计",count,"按总数判断",people===count ? "收齐" : "未齐");
console.log("尺码 | 逐行计数 | 人工核对 | 相差");
for (const [size, n] of Object.entries(verified)) console.log(size, draft[size] || 0, n, (draft[size] || 0)-n);
const diff = Object.keys(verified).filter(s=>(draft[s]||0)!==verified[s]);
console.log("不一致的尺码",diff.join("、")||"无");
if (diff.join(",")!=="S,M,XL") process.exitCode=1;
