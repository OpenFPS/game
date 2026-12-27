// The small part of Markdown a game's description needs: headings, lists, quotes, code, bold and
// italics. The text may come from anybody, so it only ever becomes text in elements made here.
// Links and pictures stay as they were typed: nobody has checked where they lead.
const el=(tag,...inside)=>{const e=document.createElement(tag);e.append(...inside);return e}
export function inline(text){
 const out=[],marks=/`([^`]+)`|\*\*(\S(?:.*?\S)?)\*\*|\*(\S(?:[^*]*?\S)?)\*|\b_(\S(?:[^_]*?\S)?)_\b/g
 let at=0
 for(const m of text.matchAll(marks)){
  if(m.index>at)out.push(text.slice(at,m.index))
  const [all,code,strong,star,under]=m
  out.push(code!==undefined?el('code',code):strong!==undefined?el('strong',...inline(strong)):el('em',...inline(star??under)))
  at=m.index+all.length
 }
 if(at<text.length)out.push(text.slice(at))
 return out
}
export function markdown(source){
 const out=document.createDocumentFragment()
 let list,words,quote
 const close=()=>{list=words=quote=null}
 for(const line of source.split('\n').slice(0,200)){
  const text=line.trim(),head=/^(#{1,4})\s+(.+)$/.exec(text),item=/^(?:([-*+])|\d{1,3}[.)])\s+(.+)$/.exec(text),said=/^>\s?(.*)$/.exec(text)
  if(!text)close()
  // The page has its own title and sections above these.
  else if(head){close();out.append(el('h'+Math.min(6,head[1].length+2),...inline(head[2])))}
  else if(/^([-*_])(\s*\1){2,}$/.test(text)){close();out.append(el('hr'))}
  else if(item){
   const tag=item[1]?'ul':'ol'
   if(list?.localName!==tag){close();list=el(tag);out.append(list)}
   list.append(el('li',...inline(item[2])))
  }else if(said){
   if(!quote){close();quote=el('blockquote');out.append(quote)}
   else quote.append(' ')
   quote.append(...inline(said[1]))
  }else if(list)list.lastChild.append(' ',...inline(text))
  else{
   if(!words){close();words=el('p');out.append(words)}
   else words.append(' ')
   words.append(...inline(text))
  }
 }
 return out
}
