// Source physics impulse per projectile. Damage and penetration use weapon-data.js.
const types={
 '50AE':2400,'762MM':2400,'556MM':2400,'338MAG':2800,'9MM':2000,
 BUCKSHOT:600,'45ACP':2100,'357SIG':2000,'57MM':2000
}
types['556MM_BOX']=types['556MM']
export const ammunition={}
for(const [type,codes] of [
 ['9MM','glock18 elite tmp mp5'],['45ACP','usp mac10 ump45'],
 ['357SIG','p228'],['57MM','fiveseven p90'],['50AE','deagle'],
 ['BUCKSHOT','m3super90 xm1014'],['338MAG','awp'],
 ['762MM','ak47 aug scout g3sg1'],
 ['556MM','galil famas m4a1 sg552 sg550'],['556MM_BOX','m249para']
]){
 for(const code of codes.split(' '))ammunition[code]={type,force:types[type]}
}
