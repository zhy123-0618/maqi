const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {audit, decide, order, reminder, sizeOf, SIZES} = require("../src/engine.js");
const sample = name => fs.readFileSync(path.join(__dirname,"../demo",name+".txt"),"utf8").trim();
const result = choices => audit(sample("名单"), sample("接龙"), choices);
const complete = () => [["青禾","L"], ["阿川","XL"], ["可可","S"]].reduce((r,[n,s])=>result(decide(r,n,s)),result());

test("接龙条数等于名单人数，仍能找出 1 人冲突、2 人未报、1 条同码重复",()=>{
  const r=result();
  assert.deepEqual([r.total,r.lineCount,r.confirmed,r.conflicts,r.missing,r.repeats],[12,12,9,1,2,1]);
  assert.deepEqual(r.rows.filter(x=>!x.size).map(x=>x.name),["青禾","阿川","可可"]);
  assert.equal(r.ready,false);
});
test("三条确认后逐档件数与人工答案一致，导出的商家单无名字",()=>{
  const r=complete();
  assert.deepEqual([r.confirmed,r.ready,r.decisions.length],[12,true,3]);
  assert.equal(order(r),"\uFEFF尺码,件数\r\nS,3\r\nM,2\r\nL,4\r\nXL,2\r\n2XL,1\r\n合计,12\r\n");
  for (const row of r.rows) for (const type of ["csv","text"]) assert.ok(!order(r,type).includes(row.name));
});
test("未收齐时拒绝导出",()=>assert.throws(()=>order(result()),/暂时不能导出/));
test("同人同码三次仍计一件，等价写法也合并",()=>{
  const r=audit("青禾","青禾 XXl\n青禾：2xl\n青禾，２ＸＬ码");
  assert.deepEqual([r.total,r.repeats,r.confirmed,r.counts["2XL"],r.ready],[1,2,1,1,true]);
});
test("同一人先报 M 后报 L 和相反顺序都必须确认",()=>{
  for(const lines of ["禾 M\n禾 L","禾 L\n禾 M"]) {
    const r=audit("禾",lines);assert.equal(r.conflicts,1);assert.equal(r.rows[0].size,"");
    assert.equal(r.counts.M+r.counts.L,0);
  }
});
test("格式归一支持大小写、全角、码字、常见编号及表格粘贴",()=>{
  const r=audit("1. 小A\r\n2、阿川\r\n（3）乙\r\n4) 海盐", "１． 小A ｘＳ\r\n 阿川\tXL码\n乙：XXXL\n海盐、M");
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.rows.map(x=>x.size),["XS","XL","3XL","M"]);
  assert.equal(sizeOf("xxxxxl"),"5XL");assert.equal(sizeOf("2XL码"),"2XL");
});
test("同名不合并，提示加标记",()=>{
  const r=audit("阿A\n阿Ａ","阿A L");assert.equal(r.ready,false);assert.match(r.errors[0].message,/重名/);
});
test("名单外人员标出接龙原行，不能误下单",()=>{
  const r=audit("甲","甲 XL\n\n乙 L");assert.equal(r.errors[0].line,3);assert.equal(r.ready,false);assert.throws(()=>order(r));
});
test("尺码以外的身高、两件、乱码与一行双码都拒绝",()=>{
  for (const x of ["170","M L","2件","L×2","XL+L","6XL","均码","L改成M","M/S"]) {
    const r=audit("林","林 "+x);assert.equal(r.errors.length,1,x);assert.equal(r.ready,false);
  }
});
test("不吞掉姓名末尾的英文字母，禁止无分隔符的猜测",()=>{
  assert.equal(audit("夏L","夏L").errors.length,1);
  assert.equal(audit("夏L","夏L S").rows[0].size,"S");
});
test("未输接龙可以逐人补录，未输名单不可导出",()=>{
  assert.equal(audit("小满","").missing,1);
  assert.equal(audit("","").ready,false);
  const r=audit("小满","");assert.equal(audit("小满","",decide(r,"小满","5XL")).ready,true);
});
test("更新一人的原始接龙只撤销该人的确认，其他决定不变",()=>{
  const r=audit(sample("名单"),sample("接龙")+"\n青禾 S",complete().decisions);
  assert.deepEqual([r.confirmed,r.decisions.length,r.conflicts,r.ready],[11,2,1,false]);
  assert.equal(r.rows.find(x=>x.name==="青禾").size,"");
});
test("撤销补录重锁订货单，重复改码不加件",()=>{
  const r=complete(), x=result(decide(r,"阿川","M"));
  assert.deepEqual([x.counts.XL,x.counts.M,x.total,x.confirmed],[1,3,12,12]);
  const y=result(decide(x,"阿川",""));assert.equal(y.ready,false);assert.equal(y.missing,1);
});
test("提醒文字只列待核对人，不公开其尺码",()=>{
  const text=reminder(result());for(const n of ["青禾","阿川","可可"]) assert.ok(text.includes(n));
  assert.doesNotMatch(text,/小满|南星|[SMLX]/);assert.equal(reminder(complete()),"");
});
test("超限批量输入显示错误，300 人全部确认时准确计数",()=>{
  const rows=Array.from({length:300},(_,i)=>"队员"+(i+1));
  const r=audit(rows.join("\n"),rows.map((n,i)=>n+" "+SIZES[i%SIZES.length]).join("\n"));
  assert.equal(r.ready,true);assert.equal(Object.values(r.counts).reduce((a,b)=>a+b),300);
  assert.ok(audit(rows.join("\n")+"\n额外","").errors.length);
  assert.ok(audit("甲","甲 L\n".repeat(1201)).errors.length);
});
test("特殊昵称不会改写对象属性，商家单只允许标准尺码与整数",()=>{
  const r=audit("__proto__\nconstructor\n=1+1","__proto__ M\nconstructor XL\n=1+1 S");
  assert.equal(r.ready,true);assert.doesNotMatch(order(r),/=|proto|constructor/);
});
test("手工输入的无效尺码与不存在的姓名不能写入核对记录",()=>{
  const r=result();assert.throws(()=>decide(r,"青禾","均码"));assert.throws(()=>decide(r,"陌生人","S"));
});
test("在 2—18 人的模拟班级中打乱顺序、重复每行，合计和逐档数量都保持不变",()=>{
  for(let i=2;i<=18;i++) {
    const names=Array.from({length:i},(_,k)=>"队员"+k), reply=names.map((n,j)=>n+" "+SIZES[(i+2*j)%9]);
    const expected=audit(names.join("\n"),reply.join("\n"));
    const actual=audit(names.join("\n"),[...reply,...reply.reverse()].join("\n"));
    assert.equal(actual.repeats,i); assert.deepEqual(actual.counts,expected.counts);assert.equal(actual.confirmed,i);
  }
});
test("数字代号与接龙序号可以共存，冒号前的名单编号不丢失",()=>{
  const r=audit("01\n02\n小河","01: M\n02：L\n1: 小河 XL");
  assert.deepEqual(r.errors,[]);assert.deepEqual(r.rows.map(p=>p.size),["M","L","XL"]);
});
test("仅接龙开头的固定标题可略过，反馈仍按原行号定位",()=>{
  const r=audit("小河","#接龙\n1. 小河 XL\n2. 小河 L");
  assert.equal(r.lineCount,2);assert.equal(r.conflicts,1);
  assert.deepEqual(r.rows[0].records.map(x=>x.line),[2,3]);
  assert.ok(audit("小河","小河 M\n#接龙").errors.length);
});
