(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const C=Maqi;
  const KEY="maqi/order/v1";
  const escapeHtml=t=>String(t).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const svg=name=>'<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+ICONS[name]+'</svg>';
  document.querySelectorAll("[data-icon]").forEach(el=>{
    const button=el.closest("button");
    if(button && button.title && !button.hasAttribute("aria-label")) button.setAttribute("aria-label",button.title);
    el.outerHTML=svg(el.dataset.icon);
  });
  const modal=$("modal");
  const dataOf=(s)=>C.audit(s.roster,s.replies,s.decisions);
  const demo=()=>({...DEMO,decisions:[]});
  function unpack(raw){
    const x=JSON.parse(raw);
    if(!x || x.version!==1 || typeof x.title!=="string" || !x.title.trim() ||
      x.title.length>36 || /[\x00-\x1F\u202a-\u202e\u2066-\u2069]/.test(x.title) ||
      typeof x.roster!=="string" || typeof x.replies!=="string" ||
      !Array.isArray(x.decisions) || x.decisions.length>C.LIMIT) throw Error("不是可用的码齐备份。");
    const r=dataOf(x);
    if (r.errors.length || r.decisions.length!==x.decisions.length) throw Error("名单或确认记录有误，请选择完整的备份。");
    return {version:1,title:x.title.trim(),roster:x.roster,replies:x.replies,decisions:r.decisions,demo:!!x.demo && x.roster===DEMO.roster && x.replies===DEMO.replies};
  }
  let state=demo(), writable=true, damaged=false;
  let saved=null;
  try {
    saved=localStorage.getItem(KEY);
    if (saved!==null) {try{state=unpack(saved);}catch{damaged=true;}}
    localStorage.setItem(KEY+"/probe","ok");localStorage.removeItem(KEY+"/probe");
  }catch{writable=false;}
  let result=dataOf(state), filter=result.pending?"pending":"all", toastTimer, undo=null;
  function showSave(){
    $("storage").textContent=damaged?"旧数据未读取":!writable?"临时模式":state.demo&&!state.decisions.length?"本机离线运行":"已保存到本机";
    $("storage").classList.toggle("off",damaged||!writable);
    $("warning").hidden=writable&&!damaged;
    $("warning").textContent=damaged?"原有数据无法读取，当前只显示演示。可在“备份管理”保存旧文件并清除异常记录。":!writable?"浏览器暂时无法保存记录。关闭前请在“备份管理”下载本地备份。":"";
  }
  function save(next){
    state=next;result=dataOf(next);
    if (!damaged) {
      try {
        saved=JSON.stringify(state);localStorage.setItem(KEY,saved); writable=true;
      } catch{writable=false;}
    }
    showSave();
  }
  function notify(message,previous=null) {
    clearTimeout(toastTimer);undo=previous;
    $("toast").hidden=false;
    $("toast").innerHTML=svg("CheckCircle2")+"<span>"+escapeHtml(message)+"</span>"+(previous?'<button data-do="undo">撤销</button>':"");
    toastTimer=setTimeout(()=>{$("toast").hidden=true;undo=null;},previous?5500:3000);
  }
  const hint=(text,cls="",icon="Info")=>'<div class="note-box '+cls+'">'+svg(icon)+'<span>'+text+'</span></div>';
  const btn=(label,act,cls="primary",icon="")=>'<button type="button" class="'+cls+'" data-do="'+act+'">'+(icon?svg(icon):"")+label+'</button>';
  const actionRow=body=>'<div class="button-row">'+body+'</div>';
  function openBox(title,body,large=false){
    $("toast").hidden=true;undo=null;
    modal.className=large?"large":"";
    modal.innerHTML='<div class="modal-head"><h2 id="dialogTitle">'+escapeHtml(title)+'</h2><button class="icon-button" aria-label="关闭" data-do="close">'+svg("X")+'</button></div><div class="modal-content">'+body+'</div>';
    if(!modal.open) modal.showModal();
    modal.scrollTop=0;
  }
  function resetView(){
    filter=result.pending?"pending":"all";$("search").value="";$("rows").scrollTop=0;
    render();window.scrollTo(0,0);
  }
  function drawPeople(){
    const q=$("search").value.normalize("NFKC").trim().toLowerCase();
    const list=result.rows.map((r,i)=>({...r,index:i})).filter(r=>{
      const keep=filter==="all" || (filter==="pending"&&!r.size) ||
        (filter==="repeat"&&r.repeats) || (filter==="manual"&&r.manual);
      return keep&&r.name.toLowerCase().includes(q);
    });
    $("tabs").innerHTML=[
      ["pending","待处理",result.pending],["all","全部",result.total],
      ["repeat","同码重复",result.rows.filter(r=>r.repeats).length],
      ["manual","手动确认",result.decisions.length]
    ].map(([key,label,n])=>'<button class="tab" data-tab="'+key+'" aria-pressed="'+(key===filter)+'">'+label+'<span>'+n+'</span></button>').join("");
    if(!list.length){
      const clean=filter==="pending"&&result.ready&&!q;
      $("rows").innerHTML='<div class="empty">'+svg(clean?"CheckCircle2":"Search")+
        '<h3>'+(clean?"全员尺码已确认":q?"没找到匹配的人":"这组暂时没有记录")+'</h3><div>'+
        (clean?"共 "+result.total+" 件，可以核对订货单。":"试试切换分组或清空搜索。")+"</div>"+btn("查看全部","all","outline")+"</div>";
    }else{
      $("rows").innerHTML=list.map(r=>{
        const [flag,kind,act]=r.manual?["手动确认","manual","修改尺码"]:r.type==="missing"?["未报尺码","missing","补录尺码"]:r.type==="conflict"?["尺码冲突","conflict","确认尺码"]:r.repeats?["已合并","repeat","查看记录"]:["已确认","matched","修改尺码"];
        const desc=r.status==="conflict"?r.options.map(s=>'<span class="pair">第 '+r.records.find(x=>x.size===s).line+' 行 <b>'+s+"</b></span>").join('<span class="and">/</span>'):
          r.status==="missing"?"名单中有，接龙未填":'<b>'+r.size+"</b>　"+(r.manual?(r.type==="missing"?"手动补录":"已核实"):r.repeats?r.records.length+" 条同码记录":("第 "+r.records[0].line+" 行"));
        return '<div class="person" data-person="'+r.index+'"><div class="who"><span class="avatar av'+((r.index+2)%5)+'" aria-hidden="true">'+escapeHtml([...r.name][0])+'</span><span class="name">'+escapeHtml(r.name)+'</span></div><span class="flag '+kind+'">'+
          svg(kind==="missing"?"CircleDashed":kind==="conflict"?"CircleAlert":kind==="repeat"?"Copy":"Check")+flag+
          '</span><div class="detail">'+desc+'</div><button class="row-action '+(r.size?"subtle":"soft")+'" data-pick="'+r.index+'" aria-label="'+escapeHtml(r.name)+"，"+act+'">'+act+svg("ChevronRight")+'</button></div>';
      }).join("");
    }
    $("bottomHint").innerHTML=result.ready?svg("CircleCheck")+"<span>全员已确认，每人计一件。可随时修改尺码。</span>":
      state.demo?svg("Info")+"<span>试一试，青禾选 L，阿川补 XL，可可补 S。</span>"+btn("重置演示","reset","bare"):
      svg("Info")+"<span>不同尺码需向本人确认。同人同码的重复回复只算一件。</span>";
  }
  function render(){
    showSave();
    const r=result;
    $("title").textContent=state.title;$("title").title=state.title;
    $("demo").hidden=!state.demo;
    $("confirmed").textContent=r.confirmed;$("total").textContent="/ "+r.total;
    const percent=r.ready?100:Math.min(99,Math.round(100*r.confirmed/r.total));
    $("percent").textContent=percent+"%";$("fill").style.width=percent+"%";$("track").setAttribute("aria-valuenow",percent);
    const stat=(icon,label,count,end,cls="")=>'<span class="stat '+cls+'">'+svg(icon)+label+' <strong>'+count+'</strong> '+end+"</span>";
    $("stats").innerHTML=(r.ready?
      '<span class="stat done">'+svg("CheckCircle2")+"全员已确认</span>"+stat("UserRoundCheck","手动确认",r.decisions.length,"人"):
      stat("CircleAlert","尺码冲突",r.conflicts,"人","problem")+stat("CircleDashed","未报尺码",r.missing,"人","waiting"))+
      stat("Copy","同码合并",r.repeats,"条");
    $("reminder").disabled=r.ready;
    $("reminder").title=r.ready?"已全部确认":"复制待处理人员的提醒文字，不会自动发送";
    drawPeople();
    $("mode").textContent=r.ready?"可下单":"仅计已确认";
    $("mode").classList.toggle("complete",r.ready);
    const max=Math.max(...Object.values(r.counts),1);
    const shown=C.SIZES.filter(k=>["S","M","L","XL","2XL"].includes(k)||r.counts[k]>0);
    $("chart").innerHTML=shown.map(k=>'<div class="bar '+(r.counts[k]===max?"peak":"")+'" aria-label="'+k+" 码 "+r.counts[k]+' 件"><b>'+k+'</b><div class="bar-track"><i style="width:'+100*r.counts[k]/max+'%"></i></div><strong>'+r.counts[k]+"</strong></div>").join("");
    $("quantityLabel").textContent=r.ready?"订货合计":"已确认合计";$("sum").textContent=r.confirmed;
    $("export").disabled=!r.ready;
    $("exportHelp").innerHTML=r.ready?svg("ShieldCheck")+"订货单不含姓名和接龙原文":svg("LockKeyhole")+"还需核对 "+r.pending+" 人，完成后可导出";
  }
  let currentRow=null, selected=null;
  function choose(i){
    currentRow=result.rows[i];const r=currentRow;
    selected=r.size;
    const lines=r.records.map(x=>"第 "+x.line+" 行报 "+x.size).join("，");
    openBox(r.type==="conflict"?"确认最终尺码":r.type==="missing"&&!r.manual?"补录尺码":"核对尺码",
      '<div class="pick-head"><span class="pick-name">'+escapeHtml(r.name)+'</span><span>'+(r.size?"当前 "+r.size+" 码":"尚未计入订货单")+"</span></div>"+
      '<div id="originLines">'+hint((lines?lines+"。":"原接龙中没有这位同学的记录。")+
      (r.type==="conflict"?"请根据本人回复确认，不能只按先后顺序判断。":r.repeats?"多条相同尺码只计一件。":"请以本人回复为准。"),r.type==="conflict"?"warn":"")+
      '</div><h3>最终尺码</h3><div class="sizes" role="group" aria-label="最终尺码">'+C.SIZES.map(k=>'<button class="size'+(selected===k?" chosen":"")+'" data-size="'+k+'" aria-pressed="'+(selected===k)+'">'+k+"</button>").join("")+'</div>'+
      actionRow((r.manual?btn("撤销手动确认","clearPick","link-button left"):"")+btn("取消","close","outline")+'<button id="chooseSave" class="primary" data-do="savePick" '+(!selected?"disabled":"")+'>确认尺码</button>'));
  }
  function applyChoice(size){
    const prev=state;
    const next={...state,decisions:C.decide(result,currentRow.name,size)};
    save(next);modal.close();
    if(!result.pending && filter==="pending") {filter="manual";$("search").value="";}
    if(result.pending && filter==="manual" && !result.decisions.length) filter="pending";
    render();
    notify(size?currentRow.name+" 已确认 "+size+" 码":"已恢复原始接龙的核对结果",prev);
  }
  const revision={};
  function editor(isNew){
    revision.isNew=isNew;
    const src=isNew?{title:"",roster:"",replies:""}:state;
    openBox(isNew?"新建收码单":"编辑名单与接龙",
      '<p class="modal-description">一张单只收一款衣服，每人一件。名单可以用代号，两边写法须一致。</p>'+
      '<label class="control"><span>收码单名称</span><input id="editTitle" maxlength="36" autocomplete="off" placeholder="例如，秋季运动会班服"></label>'+
      '<div class="editor-fields"><label class="control"><span>应收名单 <small>每行一人</small></span><textarea id="roster" spellcheck="false" maxlength="14000" placeholder="小满&#10;南星&#10;青禾"></textarea></label>'+
      '<label class="control"><span>群接龙 <small>姓名和尺码间留空格，可后补</small></span><textarea id="replies" spellcheck="false" maxlength="65000" placeholder="1. 小满 M&#10;2. 南星 XL&#10;3. 青禾 L"></textarea></label></div>'+
      '<div class="helper"><span id="inputCount"></span>'+btn("查看填写格式","format","link-button")+"</div>"+
      '<div id="format" hidden>'+hint("支持 XS、S、M、L、XL、2XL 至 5XL。XXL 至 XXXXXL 按 2XL 至 5XL 合并。首行可带“#接龙”，编号请用“1. 姓名 尺码”。同名请两边都加标记，如南星甲、南星乙。")+"</div>"+
      '<div id="inputErrors" class="error-text" role="alert"></div>'+
      '<div class="helper"><span>'+(isNew?"本机只留当前一张单，有需要请先备份。":"某人的原始接龙有变动时，仅该人的手动确认会撤销。")+"</span></div>"+
      actionRow(btn("取消","close","outline")+btn("开始核对","applyEdit","primary","ArrowRight")),true);
    $("editTitle").value=src.title;
    for (const id of ["roster","replies"]){$(id).value=src[id];$(id).addEventListener("input",updateInputs);}
    function updateInputs(){
      const count=id=>$(id).value.split(/\r?\n/).filter(line=>line.trim()).length;
      $("inputCount").textContent="名单 "+count("roster")+" 行　接龙 "+count("replies")+" 行";
      $("inputErrors").textContent="";
    }
    updateInputs();if(isNew)$("editTitle").focus();
  }
  function applyEditor(){
    const title=$("editTitle").value.trim();
    if(!title || /[\x00-\x1F\u202a-\u202e\u2066-\u2069]/.test(title)){
      $("inputErrors").textContent="请填写有效的收码单名称。";$("editTitle").focus();return;
    }
    const roster=$("roster").value,replies=$("replies").value;
    const r=C.audit(roster,replies,revision.isNew?[]:state.decisions);
    if(r.errors.length){
      $("inputErrors").innerHTML="请修正 "+r.errors.length+" 处问题，点击可定位。"+
        r.errors.slice(0,5).map(e=>'<button data-focus="'+e.field+'" data-line="'+e.line+'">'+(e.field==="roster"?"名单":"接龙")+(e.line?"第 "+e.line+" 行":"")+"　"+escapeHtml(e.message)+"</button>").join("");
      $("inputErrors").scrollIntoView({block:"nearest"});return;
    }
    const next={version:1,title,roster,replies,decisions:r.decisions,demo:roster===DEMO.roster && replies===DEMO.replies};
    if(revision.isNew && (!state.demo || state.decisions.length)) {
      return confirmReplace(next,"新建收码单将替换当前单据",true);
    }
    const lost=revision.isNew?0:state.decisions.length-next.decisions.length;
    if(lost>0) return confirmReplace(next,"有 "+lost+" 条手动确认会因原文变化而失效",true);
    changeSheet(next);
  }
  function focusLine(id,n){
    const field=$(id),lines=field.value.split("\n");
    const start=n>1?lines.slice(0,n-1).join("\n").length+1:0;
    field.focus();field.setSelectionRange(start,start+(lines[Math.max(n-1,0)]||"").length);
    field.scrollTop=Math.max(0,(n-2)*parseFloat(getComputedStyle(field).lineHeight));
  }
  function changeSheet(next){
    save(next);modal.close();resetView();
    notify("名单 "+result.total+" 人，接龙 "+result.lineCount+" 条。"+(result.ready?"全部已确认。":"还有 "+result.pending+" 人需要核对。"));
  }
  let pendingSheet=null;
  function confirmReplace(next,reason,canEdit=false){
    pendingSheet=next;
    openBox("确认更换数据",'<p class="modal-description">'+escapeHtml(reason)+"。如需保留原始记录，请先下载当前备份。</p>"+
      hint("即将载入「"+escapeHtml(next.title)+"」，共 "+dataOf(next).total+" 人。","warn")+
      actionRow(btn("备份当前单","saveBackup","link-button left")+btn(canEdit?"返回编辑":"取消",canEdit?"returnEdit":"close","outline")+btn("确认替换","replace")));
  }
  function download(filename,text,mime){
    const url=URL.createObjectURL(new Blob([text],{type:mime}));
    const a=document.createElement("a");a.href=url;a.download=filename;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  const stamp=()=>{const d=new Date();return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,"0")).join("");};
  async function copyText(text,label){
    try {
      await navigator.clipboard.writeText(text);
      if(modal.open)modal.close();
      notify(label+"已复制");
    } catch {
      openBox("手动复制"+label,'<p class="modal-description">浏览器没有授予剪贴板权限。选中下方文字，用 Ctrl+C 或 ⌘C 复制。</p>'+
        '<textarea id="copyField" class="modal-text" readonly rows="6"></textarea>'+actionRow(btn("关闭","close","outline")));
      $("copyField").value=text;$("copyField").focus();$("copyField").select();
    }
  }
  function showOrder(){
    if(!result.ready)return;
    const entries=C.SIZES.filter(s=>result.counts[s]).map(s=>[s+" 码",result.counts[s]]);
    entries.push(["合计",result.total]);
    openBox("确认订货单",'<p class="modal-description">发送给商家前，请核对件数及商家的尺码写法。XXL 在单中写作 2XL。</p>'+
      '<div class="receipt">'+entries.map(([k,n])=>"<div><span>"+k+"</span><strong>"+n+" 件</strong></div>").join("")+"</div>"+
      hint("只导出尺码和件数，不附姓名、单据名称或群接龙。","extra","ShieldCheck")+
      actionRow(btn("复制文字","copyOrder","outline","Copy")+btn("下载 CSV","csv","primary","Download")));
  }
  function backup(){
    openBox("备份管理",'<p class="modal-description">本机仅保留一张单。换电脑或移动文件前，请先备份。备份含名单与接龙原文，仅供经办人保管。</p>'+
      (damaged?'<div class="card-row"><div>未读取的旧数据</div>'+btn("另存原文","damaged","outline")+'</div>':"")+
      '<div class="card-row"><div>下载当前备份<small>保存原始内容和手动确认</small></div>'+btn("下载","saveBackup","outline","Download")+"</div>"+
      '<div class="card-row"><div>从备份恢复<small>选择码齐导出的 JSON 文件</small></div><input id="file" type="file" accept=".json,application/json" hidden>'+btn("选择文件","restore","outline","Upload")+"</div>"+
      '<div id="restoreError" role="alert" class="error-text"></div>'+
      '<div class="card-row"><div>清除本机记录<small>清除后重新显示演示单</small></div>'+btn("清除","clear","danger","Trash2")+"</div>"+
      actionRow(btn("完成","close","primary")));
    $("file").onchange=async e=>{
      const file=e.target.files[0];if(!file)return;
      try{
        if(file.size>1400000)throw Error("文件过大，请检查备份。");
        const s=unpack((await file.text()).replace(/^\ufeff/,""));
        confirmReplace(s,"恢复备份会替换本机正在处理的收码单");
      }catch(err){if($("restoreError"))$("restoreError").textContent=err instanceof SyntaxError?"文件格式不正确，当前数据未更改。":err.message; }
    };
  }
  function help(){
    openBox("怎样核对一张班服单",
      '<h3>1　粘贴两份内容</h3><p class="text">点“新建收码单”，粘贴一行一人的应收名单。接龙写成“1. 小满 M”或“小满 M”，也能粘贴表格两列。首行“#接龙”自动略过。名单内的代号须唯一。</p>'+
      '<h3>2　处理例外</h3><p class="text">同人同码自动合并。不同尺码先问本人，再点“确认尺码”。未报的人可直接补录。“复制提醒”只生成文字，不会代发消息。</p>'+
      '<h3>3　把汇总发给商家</h3><p class="text">每人都确认后，点“导出订货单”，复制文字或下载 CSV。只适合单款、每人一件，同一单请使用同一份尺码表。</p>'+
      '<h3>能识别哪些尺码？</h3><p class="text">XS、S、M、L、XL、2XL、3XL、4XL、5XL。兼容全角、小写及 XXL 至 XXXXXL。不按身高猜码，不读取聊天软件。</p>'+
      '<h3>如何留存？</h3><p class="text">同一台电脑、同一浏览器、同一入口自动保存当前单。隐私窗口或清除浏览数据可能丢失，重要单据请下载备份。</p>'+
      hint("演示单中，青禾选 L、阿川补 XL、可可补 S，核对后共 12 件。","extra")+
      actionRow(btn("载入演示","reset","outline")+btn("知道了","close")));
  }
  const actions={
    close:()=>modal.close(), new:()=>editor(true), edit:()=>editor(false), help, backup,
    format:()=>{$("format").hidden=!$("format").hidden;},
    applyEdit:applyEditor, savePick:()=>{if(selected)applyChoice(selected);},clearPick:()=>applyChoice(""),
    reset:()=>{if(state.demo&&!state.decisions.length){changeSheet(demo());}else confirmReplace(demo(),"载入演示将替换当前收码单");},
    replace:()=>{if(pendingSheet){damaged=false;changeSheet(pendingSheet);pendingSheet=null;}},
    returnEdit:()=>{
      const old=pendingSheet;editor(revision.isNew);
      $("editTitle").value=old.title;$("roster").value=old.roster;$("replies").value=old.replies;
      $("roster").dispatchEvent(new Event("input"));pendingSheet=null;
    },
    all:()=>{filter="all";$("search").value="";drawPeople();},
    undo:()=>{if(undo){save(undo);resetView();notify("已撤销上次修改");}},
    remind:()=>{if(result.pending)copyText(C.reminder(result),"提醒文字");},
    order:showOrder,copyOrder:()=>copyText(C.order(result,"text"),"订货单"),
    csv:()=>{download("班服订货单-"+stamp()+".csv",C.order(result),"text/csv;charset=utf-8");modal.close();notify("已生成订货单，共 "+result.confirmed+" 件");},
    saveBackup:()=>{
      download("码齐-个人备份-"+stamp()+".json",JSON.stringify(state,null,2),"application/json;charset=utf-8");
      if(modal.open){const c=modal.querySelector(".modal-content");if(!c.querySelector("[data-saved]"))c.insertAdjacentHTML("beforeend",'<div data-saved="1">'+hint("已生成备份，请查看浏览器下载记录。","extra","CheckCircle2")+"</div>");}
    },
    damaged:()=>download("未读取的原始内容.txt",saved||"","text/plain;charset=utf-8"),
    restore:()=>$("file").click(),
    clear:()=>openBox("清除本机记录？",hint("当前名单、群接龙和手动确认会从这个浏览器删除。已经下载的文件保留。","warn")+actionRow(btn("取消","close","outline")+btn("确认清除","confirmClear","danger"))),
    confirmClear:()=>{
      try{localStorage.removeItem(KEY);damaged=false;writable=true;saved=null;}catch{writable=false;}
      state=demo();result=dataOf(state);modal.close();resetView();notify(writable?"本机记录已清除":"请在浏览器设置中清除本机记录");}
  };
  document.addEventListener("click",e=>{
    const b=e.target.closest("button");if(!b||b.disabled)return;
    const d=b.dataset;
    if(d.do && Object.hasOwn(actions,d.do))actions[d.do]();
    else if(d.tab){filter=d.tab;$("search").value="";$("rows").scrollTop=0;drawPeople();}
    else if(d.pick!==undefined)choose(Number(d.pick));
    else if(d.size){
      selected=d.size;modal.querySelectorAll("[data-size]").forEach(el=>{
        const chosen=el.dataset.size===selected;el.classList.toggle("chosen",chosen);el.setAttribute("aria-pressed",chosen);});
      $("chooseSave").disabled=false;
    }else if(d.focus) focusLine(d.focus,Number(d.line));
  });
  $("search").addEventListener("input",()=>{$("rows").scrollTop=0;drawPeople();});
  window.addEventListener("storage",e=>{
    if(e.key!==KEY||e.newValue===saved)return;
    try{state=e.newValue===null?demo():unpack(e.newValue);saved=e.newValue;result=dataOf(state);if(modal.open)modal.close();damaged=false;resetView();notify("已同步另一窗口保存的收码单");}
    catch{damaged=true;showSave();}
  });
  render();
  // 只有本地桌面启动器有保活路由，不发送活动名、名单、姓名或接龙。
  if(location.hostname==="127.0.0.1" && location.protocol==="http:" && location.port==="18761"){
    const ping=()=>fetch("/alive",{method:"GET",cache:"no-store",credentials:"omit"}).catch(()=>{});
    ping();setInterval(ping,30000);
  }
})();
