import {JSDOM} from 'jsdom';
import {Readability} from '@mozilla/readability';
import createDOMPurify from 'dompurify';
import {checkedUrl,parseStaticHtml} from './webclip-support.mjs';

// 160 is the legacy implementation limit, not a user-specified requirement.
export function paragraphSummary(text) {
  const chars=Array.from(String(text||'').replace(/\s+/g,' ').trim());
  return chars.slice(0,160).join('')+(chars.length>160?'...':'');
}

// Input must already have been obtained by safeGet. No fromURL, fetch or browser.
export function parseArticleHtml(html,sourceUrl) {
  const url=checkedUrl(sourceUrl).href;
  const timings={};let start=performance.now();
  const legacy=parseStaticHtml(html);timings.legacyMs=performance.now()-start;
  start=performance.now();
  // Undefined runScripts/resources explicitly retain jsdom's inert defaults:
  // no page scripts, handlers, frames, stylesheets or image downloads.
  const dom=new JSDOM(html,{url,runScripts:undefined,resources:undefined});
  try {
    const document=dom.window.document;
    // The validated final response URL, not an untrusted <base>, is our base.
    document.querySelectorAll('base').forEach(node=>node.remove());
    // Auxiliary content must not become an article or the fallback first paragraph.
    document.querySelectorAll('nav,header,footer,aside,form,button,select,svg,dialog,script,style,noscript,template,[hidden],[aria-hidden="true"]').forEach(node=>{
      // Readability may use JSON-LD metadata; legacy candidates already captured it.
      node.remove();
    });
    document.querySelectorAll('[role],[id],[class]').forEach(node=>{
      if(/^(navigation|banner|contentinfo|complementary)$/.test(node.getAttribute('role')||'')||/(navigation|breadcrumb|cookie|newsletter|sidebar|site-footer|site-header|share-tools)/i.test(`${node.id} ${node.className}`))node.remove();
    });
    timings.domMs=performance.now()-start;
    start=performance.now();
    let article=null,error=null;
    try {article=new Readability(document.cloneNode(true)).parse();}
    catch(e){error=e.message;}
    timings.readabilityMs=performance.now()-start;
    start=performance.now();
    const purify=createDOMPurify(dom.window);
    const sanitize=markup=>purify.sanitize(markup,{
      ALLOWED_TAGS:['p','div','section','article','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','pre','code','br','strong','em','b','i','a','table','thead','tbody','tr','th','td'],
      ALLOWED_ATTR:[],ALLOW_DATA_ATTR:false,ALLOW_ARIA_ATTR:false,
      RETURN_DOM_FRAGMENT:true,
    });
    const fragment=sanitize(article?.content||'');
    // Keep the existing plain-text UI contract; no remote markup reaches it.
    const plain=node=>node.nodeType===3?node.textContent:Array.from(node.childNodes).map(plain).join('')+(/^(P|DIV|SECTION|ARTICLE|H[1-6]|LI|BLOCKQUOTE|PRE|BR|TR)$/.test(node.nodeName)?'\n\n':'');
    const readableBody=plain(fragment).replace(/[\t ]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
    // Explicit, unique body structure outranks Readability's length heuristic.
    // Link-heavy containers and multiple competing bodies remain uncertain.
    let selector='article';let scopes=Array.from(document.querySelectorAll(selector));
    if(!scopes.length){selector='main,[role="main"]';scopes=Array.from(document.querySelectorAll(selector));}
    if(!scopes.length){selector='[itemprop~="articleBody"]';scopes=Array.from(document.querySelectorAll(selector));}
    scopes=scopes.filter(node=>!scopes.some(parent=>parent!==node&&parent.contains(node)));
    const linkRatio=node=>Array.from(node.querySelectorAll('a')).reduce((n,a)=>n+a.textContent.trim().length,0)/Math.max(1,node.textContent.trim().length);
    const eligible=p=>p.textContent.trim()&&linkRatio(p)<=0.2&&!/^(navigation|menu|sign in|subscribe|accept all|copyright)\b/i.test(p.textContent.trim());
    const scope=scopes.length===1?scopes[0]:null;
    const paragraphs=scope?Array.from(scope.querySelectorAll('p')).filter(eligible):[];
    const structured=Boolean(scope&&paragraphs.length&&linkRatio(scope)<=0.2&&Array.from(scope.querySelectorAll('p')).filter(p=>p.textContent.trim()).every(eligible));
    const structuredFragment=structured?sanitize(scope.innerHTML):null;
    const structuredBody=structured?plain(structuredFragment).replace(/[\t ]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim():'';
    const usedReadability=!scopes.length&&readableBody.length>=500&&fragment.querySelectorAll('p').length>=2&&linkRatio(fragment)<=0.2;
    const used=Boolean(structuredBody)||usedReadability;
    const fullBody=structuredBody||readableBody;
    const source=structuredBody?`structured:${selector}`:usedReadability?'readability':null;
    const safeText=value=>{const span=document.createElement('span');span.textContent=value||'';return sanitize(span.outerHTML).textContent;};
    const firstParagraph=structuredBody?safeText(paragraphs[0].textContent):usedReadability?(Array.from(fragment.querySelectorAll('p')).map(p=>p.textContent.trim()).find(Boolean)||readableBody.split(/\n\s*\n/)[0]):safeText(paragraphs[0]?.textContent);
    const excerpt=paragraphSummary(firstParagraph);
    const mode=used?'full-text':excerpt?'first-paragraph':'failed';
    const body=used?fullBody:excerpt;
    const pageTitle=safeText(used?(article?.title||legacy.pageTitle):legacy.pageTitle);
    const description=safeText(legacy.description||(used?article?.excerpt:''));
    timings.sanitizeMs=performance.now()-start;
    start=performance.now();
    // Retain existing candidate priority; URL resolution is not trust approval.
    const candidates=legacy.candidates.map(candidate=>{
      try{return {...candidate,url:new URL(candidate.url,url).href};}
      catch{return candidate;}
    });
    timings.candidatesMs=performance.now()-start;
    return {...legacy,pageTitle,description,body,excerpt,candidates,
      contentDecision:{mode,source:source||(excerpt?`structured-first-p:${selector}`:null),summarySource:source||(excerpt?`structured-first-p:${selector}`:null),summaryLimit:160,reason:used?null:excerpt?'uncertain-full-structure':'no-trustworthy-body',fullFailure:used?null:scopes.length?'ambiguous-or-link-heavy-structure':'insufficient-unstructured-evidence',evidence:{selector:scopes.length?selector:null,scopeCount:scopes.length,eligibleParagraphs:paragraphs.length,linkRatio:scope?linkRatio(scope):null}},
      method:structuredBody?'structured-sanitized-text':usedReadability?'readability-sanitized-text':`${legacy.method}-fallback`,
      readability:{returnedArticle:Boolean(article),used:usedReadability,error,rawTextLength:article?.textContent?.length||0,defaultOptions:true,fallbackReason:usedReadability?null:structuredBody?'explicit-body-preferred':'insufficient-body-evidence'},
      parsingTimings:timings};
  } finally {dom.window.close();}
}
