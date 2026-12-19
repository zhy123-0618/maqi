// 码齐核对规则。纯函数既可在浏览器中使用，也可直接用 Node.js 测试。
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Maqi = factory();
})(globalThis, function () {
  "use strict";
  const SIZES = Object.freeze(["XS", "S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"]);
  const LIMIT = 300;
  const normalize = text => text.normalize("NFKC").replace(/[\u200b\ufeff]/g, "").trim();
  const numbered = /^(?:\d{1,4}\s*[.、)）:．]|\(\d{1,4}\))\s*/;
  const cleanLine = line => normalize(line).replace(numbered, "").trim();
  function sizeOf(text) {
    const code = normalize(text).toUpperCase().replace(/\s*码$/, "").trim();
    const xl = /^(X{2,5})L$/.exec(code);
    const value = xl ? xl[1].length + "XL" : code;
    return SIZES.includes(value) ? value : "";
  }

  // 名单中的名字是唯一标识。重名不自动合并，缺少尺码也不猜。
  function parse(rosterText, repliesText) {
    const errors = [];
    const names = new Map();
    let lineCount = 0;
    function fail(field, line, message) {
      errors.push({field, line, message});
    }
    if (typeof rosterText !== "string" || typeof repliesText !== "string" ||
        rosterText.length > 14000 || repliesText.length > 65000) {
      return {errors: [{field:"roster", line:0, message:"内容过长，请分单核对。"}], people: [], lineCount};
    }
    rosterText.split(/\r\n?|\n/).forEach((raw, i) => {
      if (!normalize(raw)) return;
      const name = cleanLine(raw);
      if (!name || [...name].length > 24 || /[\s,，、;；:：|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name)) {
        fail("roster", i+1, "每行填一个不带空格的姓名或代号，最多 24 字。");
      } else if (names.has(name)) {
        fail("roster", i+1, "“" + name + "”重名，请在名单和接龙两边加相同的区分标记。");
      } else {
        names.set(name, {name, records:[]});
      }
    });
    if (names.size === 0 && !errors.length) fail("roster", 0, "请先填写应收名单。");
    if (names.size > LIMIT) fail("roster",0,"一张收码单最多 " + LIMIT + " 人，请分单核对。");
    repliesText.split(/\r\n?|\n/).forEach((raw, i) => {
      if (!normalize(raw)) return;
      const original = normalize(raw);
      if (!lineCount && /^#接龙$/.test(original)) return;
      lineCount++;
      // 01: M 可能是数字代号，1: 阿川 M 则带有接龙序号。先看是否整行已可匹配。
      const digital = /^(\d+)[：:]\s*(\S+)$/.exec(original);
      const line = digital && names.has(digital[1]) ? original : cleanLine(raw);
      // 需要明确的分隔符，不能把昵称末尾的 L / M 当尺码吃掉。
      const parts = /^([^\s,，、:：;；|]+)[\s,，、:：;；|]+(.*)$/u.exec(line);
      if (!parts) return fail("replies",i+1,"请按“姓名 空格 尺码”填写，或删去无关行。");
      const [,name,code] = parts;
      const size = sizeOf(code);
      if (!names.has(name)) return fail("replies",i+1,"“"+name.slice(0,24)+"”不在名单中，请检查昵称。");
      if (!size) return fail("replies",i+1,"“"+name+"”的尺码无法识别，每行只写一个 XS 至 5XL 的尺码。");
      names.get(name).records.push({line:i+1, size});
    });
    if (lineCount > 1200) fail("replies",0,"一张收码单最多核对 1200 条接龙。");
    const people = Array.from(names.values(), p => {
      const options = [...new Set(p.records.map(x => x.size))];
      const type = options.length === 0 ? "missing" : options.length > 1 ? "conflict" : "matched";
      // 以本人全部记录为确认依据，追加新信息后使该人的旧决定失效。
      const signature = JSON.stringify([p.name, p.records.map(x => x.size)]);
      return {...p, options, type, signature, repeats:p.records.length-options.length};
    });
    return {people, lineCount, errors};
  }

  function audit(rosterText, repliesText, decisions=[]) {
    const source = parse(rosterText, repliesText);
    const manual = new Map();
    if (Array.isArray(decisions)) {
      for (const item of decisions) {
        if (item && typeof item.signature === "string" && SIZES.includes(item.size)) manual.set(item.signature, item.size);
      }
    }
    const counts = Object.fromEntries(SIZES.map(x=>[x,0]));
    let confirmed = 0, repeats = 0, missing = 0, conflicts = 0;
    const validDecisions = [];
    const rows = source.people.map(p => {
      const choice = manual.get(p.signature);
      const size = choice || (p.type === "matched" ? p.options[0] : "");
      if (choice) validDecisions.push({signature:p.signature, size:choice});
      if (size) {
        counts[size]++; confirmed++;
      } else if (p.type === "missing") missing++;
      else conflicts++;
      repeats += p.repeats;
      return {...p, size, manual:!!choice, status:choice ? "manual" : p.type};
    });
    const total = rows.length;
    const ready = total > 0 && confirmed === total && !source.errors.length;
    return {rows,counts,confirmed,total,missing,conflicts,repeats,ready,
      pending:total-confirmed,errors:source.errors,lineCount:source.lineCount,decisions:validDecisions};
  }

  function decide(result,name,size) {
    const person = result.rows.find(row=>row.name===name);
    if (!person || (size!=="" && !SIZES.includes(size))) throw Error("请重新选择姓名和尺码。");
    const keep = result.decisions.filter(item=>item.signature!==person.signature);
    if (size) keep.push({signature:person.signature,size});
    return keep;
  }
  function reminder(result) {
    const group = status => result.rows.filter(r=>r.status===status).map(r=>r.name).join("、");
    if (result.errors.length || !result.pending) return "";
    const messages = ["班服尺码核对，请以下同学私聊回复最终尺码。"];
    if (result.missing) messages.push("还未报尺码的同学有" + group("missing") + "。");
    if (result.conflicts) messages.push("报过不同尺码的同学有" + group("conflict") + "。");
    return messages.join("\n")+"\n每人一件，谢谢！";
  }

  // 对外输出采用白名单。名单、活动标题、原始接龙都没有进入订货单的路径。
  function order(result, type="csv") {
    const entries = SIZES.filter(k=>result.counts[k]>0).map(k=>[k,result.counts[k]]);
    if (!result.ready || result.errors.length || result.pending ||
        entries.reduce((n,item)=>n+item[1],0)!==result.total) throw Error("还有信息需要核对，暂时不能导出。");
    if (type==="text") return entries.map(([s,n])=>s+" 码 "+n+" 件").join("\n")+"\n合计 "+result.total+" 件";
    return "\uFEFF尺码,件数\r\n"+entries.map(pair=>pair.join(",")).join("\r\n")+"\r\n合计,"+result.total+"\r\n";
  }
  return Object.freeze({SIZES,LIMIT,sizeOf,parse,audit,decide,reminder,order});
});
