import {maps} from './public/maps.js'
// The game's page for one of the maps.
export function mapPage(html,name){
 if(name==='dust2')return html
 const {title,goal}=maps[name],dust=maps.dust2,swap=(from,to)=>{if(!html.includes(from))throw Error('Review the page: '+from);html=html.replace(from,()=>to)}
 swap('<title>'+dust.title+' • '+dust.goal+'</title>','<title>'+title+' • '+goal+'</title><meta name="map" content="'+name+'">')
 swap(dust.goal.toUpperCase()+'</small>',goal.toUpperCase()+'</small>')
 swap(dust.title.toUpperCase()+'</h1>',title.toUpperCase()+'</h1>')
 swap('Launch <b>'+dust.title+'</b>','Launch <b>'+title+'</b>')
 return html
}
