window.onerror = (m,s,l) => window.result = "FAIL " + m + " at " + s + " " + l;
window.onunhandledrejection = e => window.result="FAIL " + e.reason;
const prefs = {authuser:"0"};
const sample = {p:"data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'/>",r:[
  {t:"Predictive representations",m:"Example author · 2026",s:"Example text",u:"https://example.org/",l:{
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
Object.defineProperty(navigator,'clipboard',{value:undefined});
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
    measure(".result-snippet","body");
    measure(".result-links .f","body");
    measure(".result-access a.g",".result-access a.g");
    measure(".result-access a.l",".result-access a.l");
    if(mode==="dark") measure("#search-box","#search-form");
  }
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
