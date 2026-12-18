window.onerror = (m,s,l) => window.result = "FAIL " + m + " at " + s + " " + l;
window.onunhandledrejection = e => window.result="FAIL " + e.reason;
const prefs = {authuser:"0"};
const sample = {p:"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>",r:[
  {t:"Predictive representations",m:"A. <b>de la Cruz, Zoë</b>&nbsp;García-Smith, L O’Neill… - <i>Example Journal</i>, 2026 - example.org",s:"Example text",u:"https://example.org/",l:{
    f:{l:"Cite",u:"#fexample"},c:{l:"Cited by 5",u:"/scholar?cites=test"},
    g:{l:"PDF",u:"https://example.org/p.pdf"},l:{l:"Library",u:"https://example.org/lib"}
  }}]};
const cite = {i:[{l:"BibTeX",u:"/scholar.bib?q=test"}],l:[{l:"MLA",h:"Example citation."}]};
window.browser = {
  tabs:{query:async()=>[{id:1,url:"https://example.org/paper"}]},
  scripting:{executeScript:async()=>[{result:"scholar?oi=gsb90&q=example"}]},
  storage:{local:{get:async()=>prefs,set:async o=>Object.assign(prefs,o),remove:async()=>{}}},
  i18n:{getMessage:k=>k,getUILanguage:()=>"en-US"}
};
window.XMLHttpRequest=class{
  open(method,url){this.url=url;}
  send(){this.status=200; this.readyState=4;this.responseText=JSON.stringify(this.url.includes('gsb-cite')?cite:sample);this.onreadystatechange();}
};
// Use the actual profile worker and a private simulation of Safari tab lifecycles.
// Script injection is emulated by rebuilding the injected function in a separate scope.
const events = new Set(), created=[], removed=[], calls=[];
let listener, permission=true, behavior="normal", existing=true;
const popupURL="safari-web-extension://test/popup.html";
const sender={id:"test",url:popupURL};
const existingTab={id:85, active:false, windowId:37,status:"complete",url:"https://scholar.google.com/"};
const temporary=new Map();
browser.runtime={
  id:"test", getURL:()=>popupURL,
  onMessage:{addListener:fn=>{listener=fn;}},
  sendMessage: async msg=>listener(msg,sender)
};
browser.permissions={contains:async()=>permission};
browser.tabs={
  query:async opts=>opts.active?[{id:1,windowId:37,url:"https://example.org/paper"}]:
    (existing && opts.windowId===37 && opts.url==="https://scholar.google.com/*"?[existingTab]:[]),
  create:async opts=>{
    const tab={...opts,id:200+created.length,status:"complete"};
    created.push({...tab});
    if(behavior==="redirect")tab.url="https://accounts.google.com/Login";
    if(behavior==="loading")tab.status="loading";
    temporary.set(tab.id,tab);
    return {...tab};
  },
  get:async id=>({...temporary.get(id)}),
  remove:async id=>{removed.push(id);temporary.delete(id);},
  onActivated:{addListener:f=>events.add(f),removeListener:f=>events.delete(f)}
};
browser.scripting.executeScript=async opts=>{
  if(opts.files)return [{result:"scholar?oi=gsb90&q=example"}];
  const tab=opts.target.tabId===existingTab.id?existingTab:temporary.get(opts.target.tabId);
  calls.push({id:tab.id,fromDOM:opts.args[1]});
  const otherDoc=document.implementation.createHTMLDocument();
  if(opts.args[1]){
    otherDoc.body.innerHTML=behavior==="captcha"?'<form id="captcha-form"></form>':
      '<div class="gsc_1usr"><div class="gsc_1usr_name"><a href="/citations?user=TabReader_99">Session Test</a></div><div class="gsc_1usr_aff">Sample Lab</div></div>';
  }
  const fn=Function("location","document","fetch","return ("+opts.func.toString()+")")(new URL(tab.url),otherDoc,window.fetch);
  const result=await fn(...opts.args);
  if(behavior==="reused")tab.url="https://scholar.google.com/scholar?q=unrelated";
  if(behavior==="activated")for(const activate of events)activate({tabId:tab.id});
  return [{result}];
};

Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true});
window.fetch=async url=>({ok:true,url,json:async()=>cite,text:async()=>"@article{test, title={Example}}"});
window.addEventListener('load',async()=>{
 try {
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const get=s=>document.querySelector(s);
  const style=s=>getComputedStyle(get(s));
  const check=(x,m)=>{if(!x)throw new Error(m)};
  await sleep(50);
  const menu=get('#appearance select');
  check(menu && get('.result a.f'),"no control or result "+document.body.innerText.slice(0,120));
  const reports=[];
  const lum=rgb=>rgb.match(/[0-9]+/g).slice(0,3).map(s=>Number(s)/255)
      .map(v=>v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4))
      .reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
  function measure(selector, bgSelector) {
    const fg=style(selector).color,bg=style(bgSelector).backgroundColor;
    const l=lum(fg), b=lum(bg), ratio=(Math.max(l,b)+0.05)/(Math.min(l,b)+0.05);
    check(ratio>=4.5,"insufficient contrast "+selector+" "+fg+" "+bg+" "+ratio);
    reports.push(selector+" "+ratio.toFixed(2));
  }
  async function switchTo(mode) {
    menu.value=mode;
    menu.dispatchEvent(new Event("change",{bubbles:true}));
    await sleep(55);
    const dark=mode==="dark" || mode==="system"&&matchMedia("(prefers-color-scheme: dark)").matches;
    const bg=style("body").backgroundColor;
    check(bg===(dark?"rgb(28, 29, 32)":"rgb(255, 255, 255)"),mode+" style mismatch "+bg);
    reports.push(mode+" "+bg);
    if (dark) check(style("#header").backgroundColor===bg && style("#footer").backgroundColor===bg,"header/footer");
  }
  for(const mode of ["system","light","dark"]){
    await switchTo(mode);
    measure(".result-title a","body");
    measure(".result-metadata","body");
    measure(".paper-author","body");
    measure(".result-snippet","body");
    measure(".result-links .f","body");
    measure(".result-access a.g",".result-access a.g");
    measure(".result-access a.l",".result-access a.l");
    if(mode==="dark") measure("#search-box","#search-form");
  }
  const field=get("#search-box"), form=get("#search-form");
  const people=get(".mode-people"), papers=get(".mode-papers");
  const firstArticle=get(".result");
  const authorButtons=()=>Array.from(document.querySelectorAll(".paper-author"));
  const names=()=>authorButtons().map(b=>b.textContent.replace(/\s+/g," ")).join("|");
  check(people && papers && get(".people-panel").hidden, "Starts in Papers");
  check(names()==="A. de la Cruz|Zoë García-Smith|L O’Neill","Only visible authors are clickable: "+names());
  check(get(".result-metadata").textContent==="A. de la Cruz, Zoë\u00a0García-Smith, L O’Neill… - Example Journal, 2026 - example.org" &&
    get(".result-metadata i").textContent==="Example Journal" && get(".paper-author b").textContent==="de la Cruz","Preserve byline, highlights and journal");
  check(authorButtons().every(b=>b.type==="button" && b.tabIndex===0 && b.getAttribute("aria-label").includes("Search People")),"Keyboard-accessible author buttons");
  check(people.getBoundingClientRect().bottom <= get(".result").getBoundingClientRect().top, "Header overlaps the paper results");
  const bibFetch=window.fetch;
  const searches=[];
  const personName="Zoë García-Smith";
  let finishSlow;
  const card=(name,id)=>'<div class="gs_ai_chpr"><div class="gs_ai_t"><h3 class="gs_ai_name"><a href="/citations?hl=en&amp;user='+id+'&amp;untrusted=1">'+name+'</a></h3><div class="gs_ai_aff">Example Institute &amp; University</div><div class="gs_ai_cby">Cited by 42</div></div></div>';
  window.fetch=async (url,settings)=>{
    let req=new URL(url);
    searches.push(req);
    check(req.origin==="https://scholar.google.com" && req.pathname==="/citations" && req.searchParams.get("view_op")==="search_authors","Profile host and parameters");
    check(settings.credentials==="same-origin" && settings.redirect==="manual","Unexpected fetch settings");
    const name=req.searchParams.get("mauthors");
    if(name==="blocked") throw new Error("Redirect");
    if(name==="slow") return new Promise(resolve=>{finishSlow=()=>resolve({ok:true,text:async()=>card("Outdated","obsolete01")});});
    const html=name==="empty"?'<div id="gsc_sa_ccl"></div>':name==="signin"?"<h1>Sign in</h1>":
      card(personName,"example_1234")+card("Duplicate","example_1234")+card("Zoë García","other-Garcia")+
      '<div class="gs_ai_name"><a href="https://example.org/citations?user=wrong">Unsafe link</a></div>';
    return {ok:true,text:async()=>html};
  };
  field.value="";
  people.click();
  check(!searches.length && get(".people-status") && style("#main").display==="none","Empty input must not make a request");
  papers.click();
  field.value=personName;
  people.click();
  await sleep(35);
  check(searches.length===1 && searches[0].searchParams.get("mauthors")===personName,"Search selected Unicode name");
  check(document.querySelectorAll(".person-row").length===2, "Profile matching, filtering and deduplication");
  check(get(".person-name").textContent===personName && get(".person-affiliation").textContent.includes("&") && get(".person-citations").textContent==="Cited by 42","Read profile details");
  check(get(".profile-link").href==="https://scholar.google.com/citations?user=example_1234&hl=en","Only allowed Scholar profile parameters");
  check(get(".person-row").getBoundingClientRect().top>=people.getBoundingClientRect().bottom,"Header overlaps the people results");
  for(const mode of ["light","dark"]){
    await switchTo(mode);
    measure(".mode-people","#header");
    measure(".person-name","body");
    measure(".person-affiliation","body");
    measure(".person-citations","body");
    measure(".papers-by",".papers-by");
    measure(".all-profiles","body");
    check(get(".person-row").scrollWidth<=get(".person-row").clientWidth,"Profile row overflows");
  }
  check(!!listener && calls[0]?.id===85 && !calls[0].fromDOM && created.length===0, "Uses existing Scholar tab without navigation");
  check(existingTab.url==="https://scholar.google.com/" && !removed.length, "Existing tab unchanged");
  const task=(key,who="Researcher")=>({type:"find-profiles",key,href:"https://scholar.google.com/citations?view_op=search_authors&mauthors="+encodeURIComponent(who)+"&hl=en",windowId:37});
  check(!listener(task("content"),{...sender,tab:{id:1}}),"Reject messages from content scripts");
  check((await browser.runtime.sendMessage({...task("host"),href:"https://example.net/citations?view_op=search_authors&mauthors=test"})).reason==="page","Reject requests to other hosts");
  const oldURL=existingTab.url;
  existingTab.url=task("loaded").href;
  const loaded=await browser.runtime.sendMessage(task("loaded"));
  check(loaded.items?.[0].name==="Session Test" && calls.at(-1).fromDOM && created.length===0, "Read a matching search from a real page DOM");
  existingTab.url=oldURL;
  existing=false;permission=false;
  const forbidden=await browser.runtime.sendMessage(task("noaccess"));
  check(forbidden.reason==="access" && !created.length,"Missing host access does not create a tab");
  permission=true;
  const direct=await browser.runtime.sendMessage(task("native"));
  check(direct.items?.[0].id==="TabReader_99" && created[0].active===false && created[0].windowId===37 && removed[0]===created[0].id,"First-party search in same window and safe cleanup");
  behavior="captcha";
  const challenged=await browser.runtime.sendMessage(task("verify"));
  check(challenged.reason==="verification" && challenged.tabId===created.at(-1).id &&
    !removed.includes(challenged.tabId),"Preserve verification page for the user");
  for (const status of ["reused","activated","redirect"]) {
    behavior=status;
    await browser.runtime.sendMessage(task(status));
    check(!removed.includes(created.at(-1).id),"Keep tabs that were "+status);
  }
  behavior="loading";
  const running=browser.runtime.sendMessage(task("cancelled"));
  await sleep(20);
  await browser.runtime.sendMessage({type:"cancel-profiles",key:"cancelled"});
  check((await running).reason==="cancelled" && removed.includes(created.at(-1).id),"Cancellation cleans up the owned waiting tab");
  check(!events.size && !removed.includes(85),"Release tab listeners. Never remove preexisting tabs");
  reports.push("PASS signed-in tab path, temporary tab cleanup, permission handling, redirects and cancellation");
  behavior="normal";existing=true;

  papers.click();
  check(get(".result")===firstArticle && get(".people-panel").hidden && field.value===personName,"Papers restores the previous view");
  field.value="my original paper search";
  const oldHistory=JSON.stringify(prefs.history);
  for (const [index,expected] of ["A. de la Cruz",personName,"L O’Neill"].entries()) {
    const before=searches.length;
    const button=authorButtons()[index];
    (button.querySelector("b") || button).click();
    await sleep(25);
    check(people.getAttribute("aria-pressed")==="true" && !get(".people-panel").hidden &&
      field.value===expected && !!get(".person-row"),"Switch to People with the chosen name");
    check(searches.length===before+1 && searches.at(-1).searchParams.get("mauthors")===expected,
      "Exactly one search for the clicked author "+expected);
    papers.click();
    check(get(".result")===firstArticle && field.value==="my original paper search" && JSON.stringify(prefs.history)===oldHistory,
      "Preserve paper, query and history after author lookup");
  }
  reports.push("PASS author clicks, nested highlights, abbreviations and return to Papers");
  field.value="slow";
  field.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",altKey:true,cancelable:true,bubbles:true}));
  await sleep(20);
  check(!!finishSlow && !get(".people-panel").hidden, "Option-Return switches to people");
  field.value="signin";
  form.requestSubmit();
  await sleep(25);
  finishSlow();
  await sleep(20);
  check(get(".all-profiles").href.includes("mauthors=signin") && !get(".person-row") && get(".people-status").textContent.includes("couldn’t read"),"Unexpected layout and stale response handling");
  const fallback=await browser.runtime.sendMessage(task("fallback","blocked"));
  check(fallback.items?.[0]?.name==="Session Test" && removed.includes(created.at(-1).id),
    "A failed fetch can still yield a profile through the same window's first-party navigation");
  behavior="redirect";
  field.value="blocked";
  form.requestSubmit();
  await sleep(20);
  check(get(".all-profiles").href.includes("mauthors=blocked") && get(".papers-by") && get(".all-profiles").textContent.includes("Show search tab") && get(".people-status").textContent.includes("redirected"),"Redirect keeps both actions");
  behavior="normal";
  field.value="empty";
  form.requestSubmit();
  await sleep(20);
  check(get(".people-status").textContent.includes("No matching"),"No profile matches");
  field.value=personName;
  form.requestSubmit();
  await sleep(20);
  const old=get(".result");
  get(".person-row .papers-by").click();
  await sleep(30);
  check(get(".people-panel").hidden && get(".result")!==old && field.value==='author:"'+personName+'"',"Papers by this researcher uses an author query");
  check(names().includes(personName),"New paper results still have author buttons");
  const single=sample.r;
  sample.r=[
    {t:"One",m:"M.-J. Durand, A Foo, Jr. &amp; 李明 et al. – Journal, 2023"},
    {t:"Two",m:"J.Smith; Y Wang<br>Proceedings, 2025"},
    {t:"Three",m:"2022 - publisher.example"}
  ];
  field.value="multiple papers";
  form.requestSubmit();
  await sleep(20);
  check(names()==="M.-J. Durand|A Foo, Jr.|李明|J.Smith|Y Wang","Handle multiple bylines, suffixes, et al., and missing authors: "+names());
  authorButtons().at(-1).click();
  await sleep(25);
  check(field.value==="Y Wang" && searches.at(-1).searchParams.get("mauthors")==="Y Wang","Choose an author on a later result");
  papers.click();
  sample.r=single;
  get("#back").click();
  await sleep(20);
  check(names()==="A. de la Cruz|Zoë García-Smith|L O’Neill","Author buttons restored from paper history");
  check(!window.result,"A popup event generated an exception: "+window.result);
  reports.push("PASS people lookup, profile links, author filter, dark mode, redirects and stale response");
  const chooseStyle=async name=>{
    get("#settings").click();
    const dialog=get("#citation-settings"), select=get("#citation-style");
    check(dialog?.open && select && select.value===(prefs.citationStyle||"BibTeX"),"Gear shows current default");
    check(dialog.getBoundingClientRect().width<=innerWidth && dialog.scrollHeight<=dialog.clientHeight+1,"Settings fit the popup");
    measure("#citation-settings label","#citation-settings");
    measure("#citation-settings .done","#citation-settings .done");
    select.value=name;
    select.dispatchEvent(new Event("change",{bubbles:true}));
    check(prefs.citationStyle===name && get(".result a.f").title.startsWith("Copy "+name+" "),"Style saved and buttons updated");
    get("#citation-settings .done").click();
    await sleep(32);
    check(!get("#citation-settings") && get(".result a.f"),"Closing settings preserves the results");
  };
  const styles=["APA","MLA","Chicago","Harvard","Vancouver"];
  const formattedRows=styles.map(name=>({l:name,h:"M. Chen &amp; T. Wu. <i class='demo'>"+name+"</i><br>2026."}));
  const citeURLs=[];
  let choices=formattedRows;
  window.fetch=async url=>{
    citeURLs.push(url);
    return {ok:true,url,json:async()=>({l:choices})};
  };
  const clipboard={writes:0,html:"",text:"",async write([item]){
    clipboard.writes++;
    const text=await item.types["text/plain"];
    const html=await item.types["text/html"];
    clipboard.text=await text.text();
    clipboard.html=await html.text();
  }};
  Object.defineProperty(navigator,"clipboard",{value:clipboard, configurable:true});
  Object.defineProperty(window,"ClipboardItem",{value:class {
    constructor(types){this.types=types;}
  },configurable:true});
  for(const name of styles) {
    if(name==="Chicago") await switchTo("light");
    await chooseStyle(name);
    const before=citeURLs.length;
    get(".result a.f").click();
    check(clipboard.writes===before+1,"Clipboard started in the click");
    await sleep(32);
    check(citeURLs.length===before+1 && citeURLs.at(-1).includes("output=gsb-cite"),"No export requested for "+name);
    check(clipboard.text==="M. Chen & T. Wu. "+name+"\n2026." && clipboard.html.includes("<i>"+name+"</i>") &&
      !clipboard.html.includes("class=") && get("#bib-toast")?.textContent===name+" copied","Wrong plain or rich clipboard data for "+name);
  }
  const lastCitation=clipboard.text;
  choices=[{l:"MLA",h:"Different style"}];
  get(".result a.f").click();
  await sleep(30);
  check(get("#bib-title")?.textContent==="Vancouver unavailable" && !get("#bib-dialog textarea") &&
    clipboard.text===lastCitation,"Missing style must not copy a different citation");
  get("#bib-dialog").close();
  await sleep(35);
  const beforeRetry=citeURLs.length;
  choices=formattedRows;
  const normalFetch=window.fetch;
  window.fetch=async url=>url.includes("hl=de")?{ok:true,url,json:async()=>({l:[{l:"MLA",h:"Alternative"}]})}:normalFetch(url);
  await ScholarBridge.copy("example","hl=de&authuser=2",get(".result a.f"),()=>{});
  check(citeURLs.length===beforeRetry+1 && citeURLs.at(-1).endsWith("hl=en&authuser=2") &&
    clipboard.text===lastCitation && get("#bib-toast").textContent==="Vancouver copied","English fallback retains the selected account");
  window.fetch=normalFetch;
  Object.defineProperty(navigator,"clipboard",{value:undefined, configurable:true});
  get(".result a.f").click();
  await sleep(35);
  check(get("#bib-dialog textarea")?.value===lastCitation && get("#bib-title")?.textContent==="Copy Vancouver","Manual copy respects style");
  get("#bib-dialog").close();
  await sleep(35);
  await chooseStyle("BibTeX");
  await switchTo("dark");
  reports.push("PASS settings, five formatted styles, plain and rich clipboard, unavailable styles, locale, manual copy and BibTeX reset");
  window.fetch=bibFetch;
  get(".result a.f").click();
  await sleep(50);
  check(get("#bib-dialog textarea")?.value?.startsWith("@article"),"no dialog");
  measure("#bib-dialog p","#bib-dialog");
  measure("#bib-dialog textarea","#bib-dialog textarea");
  measure("#bib-dialog button:last-child","#bib-dialog button:last-child");
  get("#bib-dialog").close(); await sleep(40);
  get(".result a.f").dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true,altKey:true}));
  await sleep(40);
  measure("#cite td","body");measure("#cite th","body");measure("#import a","#import a");
  await switchTo("light"); await switchTo("system");
  window.result="PASS WebKit live styles "+reports.join(" / ");
 }catch(e){window.result="FAIL "+e.message+" "+e.stack;}
});
