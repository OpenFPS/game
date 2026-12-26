// npm run bench -- [connection] [host] [browser] [capacity] [--save file] [--against file]
// Run these one at a time on a quiet computer, and compare only with the same one.
import {readFileSync,writeFileSync} from 'node:fs'
import {cpus,loadavg} from 'node:os'
const args=process.argv.slice(2),flag=name=>{const k=args.indexOf(name);return k<0?null:args.splice(k,2)[1]}
const save=flag('--save'),against=flag('--against'),old=against?JSON.parse(readFileSync(against)).results:{}
// Capacity takes minutes, so it only runs when asked for.
const names=args.length?args:['connection','host','browser'],results={}
const machine=`${cpus()[0].model.trim()}, Node ${process.version}`,load=loadavg()[0]
console.log(machine);if(load>cpus().length/2)console.warn('Busy computer: load '+load.toFixed(1)+'. These numbers will be too high.')
const show=x=>x===undefined?'':Math.abs(x)>=100?x.toFixed(0):x.toFixed(2)
for(const name of names){
 const r=await (await import('./'+name+'.mjs')).default()
 Object.assign(results,r)
 for(const [k,v] of Object.entries(r))console.log(k.padEnd(46),show(v).padStart(9),against?'was '+show(old[k]).padStart(9):'')
}
if(save)writeFileSync(save,JSON.stringify({machine,load,results},null,1)+'\n')
