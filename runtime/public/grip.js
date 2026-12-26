import {reloadTicks} from './catalog.js'
import * as T from './three.module.min.js'

// Weapon-local poses calibrated against the held meshes. The support hand
// uses absolute coordinates except for the AK and M4 idle offsets.
const support={
 deagle:[2.6678,-3.0638,-3.109,-0.0626,-0.0533,-0.232],
 elite:[8.68053,-1.49428,-0.98587,1.33834,-1.33613,2.56765,0.09075,-0.43791,-0.39522,-0.23607,0.48653,-0.29557],
 glock18:[2.6548,-2.7294,-2.8999,-0.0779,-0.0577,-0.1664],
 usp:[2.9921,-2.8346,-3.2827,-0.1103,-0.0929,-0.2822],
 p228:[2.7039,-2.6974,-2.7836,-0.1184,-0.0261,-0.1181],
 fiveseven:[2.8075,-2.8071,-2.8684,-0.1096,-0.1014,-0.0347],
 galil:[3.147,-12.319,-1.3173,0.0435,-0.1498,0.0509],
 sg552:[2.7128,-13.3079,-1.0201,0.2222,-0.0737,0.0084],
 famas:[2.6539,-14.5327,-1.6612,0.2222,-0.0697,0.1166],
 aug:[4.7703,-15.9173,0.6637,-0.0653,-0.0106,-0.0158],
 awp:[1.991,-12.2922,-2.3199,0.2231,-0.0326,0.1743],
 scout:[2.3461,-10.7925,-1.0399,0.0576,-0.0593,0.0581],
 g3sg1:[3.0194,-12.953,-0.3715,0.2942,-0.0287,0.1696],
 sg550:[3.6321,-11.2086,-0.736,0.0957,0.0163,0.1619],
 m249para:[2.6227,-8.8844,-1.9121,0.0175,0.0022,0.0724],
 m3super90:[2.6757,-11.6745,-0.9847,0.072,-0.0024,-0.0018],
 xm1014:[2.402,-6.9961,-1.5266,0.1309,-0.0337,0.0191],
 mac10:[2.2145,-12.1834,-0.2674,0.0126,-0.0041,-0.0028],
 mp5:[2.913,-14.25,0.063,0.1151,0.0011,0.1049],
 p90:[2.7976,-13.6204,-0.5086,0.0124,-0.0738,0.0166],
 tmp:[2.9024,-11.7348,-0.9771,0.0043,-0.0482,0.0975],
 ump45:[3.5486,-12.6764,-0.3563,-0.1318,0.0558,0.2891],
}
const ak=[-.77,-1.9,-1.2,-.111,.04,-.109 ]
const arctic=[-1,-2.34,-1.47,-.244,.012,0 ]
const ctAK=[-1.08,-2.34,-1.85,-.244,.012,0 ]
const m4=[.296,-.679,-1.41,.065,-.08,.07 ]
const padded=[.399,-.652,-1.453,.128,-.107,.031 ]
const akSupport=[ak,ctAK,arctic]
// Trigger hand corrections in mesh space, grouped by glove shape.
// Each row gives wrist XYZ, wrist rotation, index and thumb rotations
// (XYZ radians), then the shared ring and little finger curl.
const trigger={
 ak47:[
  [-1.3032,0.0796,-1.5649,-0.0144,-0.1156,0.1261,0.1681,-0.2048,-0.0067,-0.1275,-0.0964,0.7564,0.7995],
  [-1.3986,0.1989,-1.866,-0.0523,-0.1344,0.0838,-0.08545,0.0708,-0.0286,-0.1134,-0.2167,0.73455,0.7998],
  [-1.4759,0.1775,-1.5631,0.0401,-0.15465,0.1198,0.0903,-0.193,0.0806,-0.0855,-0.11125,0.793,0.8],
 ],
 m4a1:[
  [-0.9643,-0.2165,-0.5843,0.0452,0.0159,0.0847,0.0283,-0.0345,0.1013,-0.1123,-0.1393,0.726,0.7995],
  [-0.7583,-0.1935,-1.0533,-0.0053,-0.244,0.0816,0.113,0.0605,0.1043,-0.0523,-0.0341,0.7659,0.7995],
  [-0.9193,-0.2085,-0.7053,0.0369,-0.0198,0.0873,0.0978,-0.12,0.1716,-0.1078,-0.1355,0.7458,0.7995],
 ],
 deagle:[
  [-1.3719,-0.4015,-0.1101,-0.0201,0.00845,0.06175,0.0522,-0.041,0.1102,-0.4072,-0.21765,0.85005,0.7163],
  [-1.5299,-0.4385,-0.3701,-0.0615,-0.0065,0.0113,0.0199,0,0.2673,-0.1967,-0.3501,0.9928,0.7106],
  [-1.2379,-0.0033,0.24,0.0227,0.2945,-0.1413,0.0058,-0.1069,0.3169,-0.4791,-0.3163,0.9017,0.7998],
 ],
 elite:[
  [-0.6679,-5.7164,3.7945,0.0118,-0.0738,0.0771,0.0682,-0.0311,-0.012,-0.1097,-0.0842,0.642,0.7764],
  [-0.8219,-5.7564,3.5825,-0.0083,-0.1042,0.0698,0.0507,-0.0391,0.0515,-0.1537,-0.1291,0.7245,0.7889],
  [-0.7376,-5.6645,3.8962,0.0299,-0.0137,0.0015,0.0941,-0.1148,0.1475,-0.1197,-0.1136,0.7409,0.7647],
 ],
 glock18:[
  [-1.3958,-0.0295,-0.4051,-0.008,-0.108,0.0744,0.1761,-0.1656,0.1187,-0.1138,-0.1275,0.7108,0.7995],
  [-1.5578,-0.2215,-0.6451,-0.0201,-0.1619,0.0698,-0.0918,0.0635,0.1446,-0.1104,-0.1667,0.8218,0.7995],
  [-1.6468,-0.2515,-0.2701,-0.0144,-0.0582,0.0698,0.056,-0.0144,0.2267,-0.091,-0.1443,0.8252,0.7995],
 ],
 usp:[
  [-1.1414,-0.4165,-0.2111,-0.0083,-0.0339,0.0888,0.0621,-0.0361,-0.0177,-0.1762,-0.0937,0.6447,0.7437],
  [-1.2924,-0.3945,-0.5481,-0.0201,-0.0601,0.0698,-0.0261,-0.0361,0.0165,-0.221,-0.1678,0.7492,0.7714],
  [-1.2584,-0.4305,-0.2311,-0.0156,-0.0529,0.0744,0.0864,-0.033,0.0838,-0.202,-0.0914,0.7287,0.7995],
 ],
 p228:[
  [-1.2741,-0.3705,-0.1421,-0.0186,0.0072,0.0877,0.1993,-0.1634,0.0291,-0.137,-0.123,0.6253,0.7995],
  [-1.2851,-0.3245,-0.3781,-0.0201,-0.0715,0.0698,0.1658,-0.2188,0.0549,-0.145,-0.1484,0.6808,0.7703],
  [-1.3781,-0.4435,-0.1441,-0.0201,-0.0122,0.0759,0.1624,-0.155,0.1054,-0.1142,-0.1234,0.7036,0.7995],
 ],
 fiveseven:[
  [-1.3332,-0.2035,-0.0051,0.0004,-0.0058,0.0828,0.1571,-0.171,0.0849,-0.1769,-0.1374,0.7006,0.7779],
  [-1.2428,-0.2335,0.0396,0.0215,-0.0372,-0.0042,0.1131,-0.1041,0.2531,-0.0961,-0.1699,0.8557,0.7996],
  [-1.4692,-0.3655,-0.1961,-0.0201,-0.0137,0.0683,0.0568,-0.098,0.1944,-0.2248,-0.2222,0.8051,0.7802],
 ],
 galil:[
  [-1.6284,-0.1695,-0.9901,0.0061,-0.1099,0.0831,0.1085,-0.0691,0.1047,-0.0865,-0.099,0.7006,0.8007],
  [-1.8854,-0.1595,-1.2101,-0.0171,-0.0897,0.0698,0.156,-0.1387,0.2073,-0.1325,-0.1762,0.7648,0.7995],
  [-1.5734,-0.1065,-1.1791,-0.0201,-0.0901,0.0698,0.1468,-0.1637,0.1408,-0.1287,-0.1405,0.7051,0.7995],
 ],
 sg552:[
  [-1.7523,-0.1725,-1.4041,-0.0171,-0.1,0.0816,0.0815,-0.1128,0.0614,-0.213,-0.1595,0.6994,0.7995],
  [-1.8693,-0.2315,-1.5911,-0.0201,-0.1319,0.07215,0.08125,-0.1588,0.12555,-0.18415,-0.21305,0.8125,0.7995],
  [-1.8163,-0.2535,-1.2741,-0.0171,-0.0255,0.0698,0.0853,-0.1204,0.164,-0.1408,-0.1739,0.7606,0.7995],
 ],
 famas:[
  [-2.3205,-0.4653,-0.6532,0.1548,0.0555,0.1609,-0.0343,-0.1047,0.0197,-0.3737,-0.14,0.8391,0.5467],
  [-2.4577,-0.6107,-0.8514,0.0075,-0.0935,0.1703,0.234,0.1566,0.0282,-0.1425,-0.0547,1.0362,0.8004],
  [-2.2677,-0.4237,-0.8744,0.02,0.0312,0.1102,0.1523,0.0399,0.0836,-0.1352,-0.3078,0.8526,0.8289],
 ],
 aug:[
  [-1.1151,-0.0282,-1.2954,-0.01615,-0.1486,0.07615,0.05815,0.0359,0.40075,0.00465,-0.14665,1.0528,0.6947],
  [-1.4721,-0.1012,-1.4454,-0.01615,-0.16685,0.0404,-0.0751,-0.0016,0.46175,0.05415,-0.26065,0.9808,0.7995],
  [-0.7131,0.3488,-2.1774,0.1661,-0.2148,0.1211,-0.4384,-0.4005,0.3688,-0.3255,-0.3745,1.0285,0.7995],
 ],
 awp:[
  [-0.5042,-0.9733,-2.27,0.0797,-0.0783,0.0699,-0.0231,-0.0875,0.3648,-0.0087,-0.1404,0.8979,0.7998],
  [-1.2882,-1.1425,-2.9091,-0.09,-0.0571,0.0987,-0.0154,0.0472,0.3376,-0.0717,-0.2925,0.9164,0.7995],
  [-0.6422,-1.1605,-2.6371,-0.0247,-0.0745,0.0638,-0.1233,0.0377,0.3277,-0.012,-0.2142,0.9377,0.7995],
 ],
 scout:[
  [-0.28366,-0.43716,-0.34078,0.16695,0.01633,-0.07995,0.24416,0.21771,0.10647,-0.38811,0.03384,0.99345,0.8],
  [-0.02166,-0.71016,0.24922,0.2007,-0.04492,-0.1632,0.46941,0.29121,0.25222,-0.33636,0.14309,1.1302,0.8],
  [-0.40955,-0.39094,-0.30702,0.23435,0.05573,-0.07,0.40147,0.07064,0.36841,-0.19571,-0.07383,1.00503,0.7995],
 ],
 g3sg1:[
  [-2.0688,0.1975,-1.7701,-0.0201,-0.05235,0.13095,0.1594,-0.1116,-0.0539,-0.13325,-0.1005,0.62855,0.7995],
  [-1.9008,0.0905,-1.6681,-0.0171,-0.0658,0.079,0.2373,-0.0725,0.0766,-0.0454,-0.1097,0.7177,0.7995],
  [-1.9308,0.0985,-1.6181,0.0103,0.0007,0.0972,0.1244,-0.0889,0.0621,-0.115,-0.1131,0.6648,0.7995],
 ],
 sg550:[
  [-1.5517,0.2485,-0.3694,0.0371,0.016,-0.0072,0.0888,-0.0327,0.1634,-0.0862,-0.1136,0.7428,0.7384],
  [-1.9195,0.1879,-0.4952,0.1062,-0.04175,0.01655,-0.154,-0.0287,0.2002,-0.1149,-0.1727,0.811,0.7557],
  [-1.7401,0.2075,-0.8051,-0.0129,-0.0282,0.0698,0.0397,-0.0475,0.0925,-0.1382,-0.1503,0.7123,0.6605],
 ],
 m249para:[
  [-1.9448,-1.5515,0.1908,0.0015,-0.0221,0.0698,0.0271,-0.0383,0.11,-0.1602,-0.1781,0.7306,0.7995],
  [-1.6755,-1.4496,0.4896,0.124,-0.0866,-0.03,-0.0704,-0.0878,0.2664,-0.0984,-0.1558,0.8667,0.8],
  [-1.8538,-1.6855,-0.0442,-0.0072,-0.0829,0.0698,-0.0967,-0.0003,0.1716,-0.1575,-0.1937,0.7891,0.7995],
 ],
 m3super90:[
  [-1.9062,-0.0704,-0.9784,-0.09365,-0.03175,0.10525,-0.03325,-0.15055,0.10105,-0.65815,-0.037,1.0219,0.8002],
  [-1.9412,-0.0704,-1.1024,-0.0929,-0.125,0.10525,0.0375,-0.1243,0.1418,-0.57665,-0.0395,1.0554,0.7996],
  [-2.0332,0.0446,-1.1404,-0.1014,-0.051,0.1045,0.0435,-0.25355,0.1448,-0.67115,-0.15175,0.92465,0.8005],
 ],
 xm1014:[
  [-1.5426,0.8336,-0.8922,-0.0201,0.0188,0.0613,0.0028,-0.1485,-0.0306,-0.4171,-0.0417,0.66665,0.7995],
  [-1.7256,0.8496,-0.8732,-0.0201,-0.0236,0.047,0.0625,-0.0915,0.0899,-0.4992,-0.0082,0.8567,0.7995],
  [-1.7633,0.8105,-0.8044,0.02,0.13855,-0.00225,-0.2277,-0.0114,0.1156,-0.47,-0.1555,0.8168,0.8],
 ],
 mac10:[
  [-1.5465,-0.8493,-0.752,0.02,0.0342,-0.027,-0.0244,-0.0095,0.1699,-0.2618,-0.0745,0.7835,0.6465],
  [-2.2059,-1.1243,-1.0288,-0.033,-0.0468,0.0755,0.0207,0.0285,0.2126,-0.1397,-0.1663,0.8723,0.7334],
  [-1.6659,-0.9131,-0.8307,-0.0153,-0.026,-0.0536,0.0259,0.0607,0.2995,-0.1143,-0.1434,0.8629,0.6987],
 ],
 mp5:[
  [-0.8035,0.3935,0.4338,0.17105,0.30865,-0.1162,-0.0502,-0.0481,0.13835,-0.1403,-0.23125,0.8018,0.8005],
  [-0.8455,0.4035,0.4338,0.17105,0.2449,-0.0987,-0.05995,-0.02885,0.1391,-0.12005,-0.2225,0.8383,0.7994],
  [-0.8335,0.3235,0.3638,0.15355,0.26415,-0.0987,-0.0817,0.00865,0.1471,-0.1343,-0.202,0.80005,0.7998],
 ],
 p90:[
  [-1.8029,0.6124,-1.5059,0.0374,-0.17295,0.0698,-0.5268,0.0329,0.3764,0.01385,-0.37285,0.7842,0.7995],
  [-2.0329,0.7974,-1.2169,0.0374,-0.2017,0.0698,-0.37255,0.0684,0.5394,-0.0449,-0.26485,0.7842,0.7998],
  [-2.1639,0.9474,-1.2169,0.0199,-0.2017,0.0698,-0.51305,0.18315,0.6749,-0.1214,-0.28635,0.7842,0.7998],
 ],
 tmp:[
  [-1.8021,-0.9608,-1.1538,-0.0176,-0.0027,0.0755,0.0924,-0.0801,0.04025,-0.2571,-0.0968,0.6793,0.757],
  [-1.8851,-0.7958,-1.1008,-0.0186,-0.0016,0.0258,0.1031,-0.1535,0.1837,-0.2096,-0.1963,0.7477,0.6966],
  [-2.0831,-0.9758,-0.9048,-0.0273,0.0049,0.0698,0.0788,-0.0285,0.1735,-0.338,-0.0352,0.8035,0.7536],
 ],
 ump45:[
  [-1.5216,-0.4565,-0.3484,0.0667,-0.0502,0.011,0.0717,-0.035,0.2071,-0.0395,-0.0787,0.8116,0.8],
  [-1.7216,-0.2525,-0.5974,0.0322,-0.1003,-0.0072,0.131,-0.0692,0.2531,-0.0547,-0.117,0.8363,0.8],
  [-1.942,-0.3325,-0.8081,-0.0186,0.0087,0.0698,0.007,-0.0311,0.1457,-0.1515,-0.188,0.7591,0.7995],
 ],
}
const v=()=>new T.Vector3()
const root=v(),middle=v(),hand=v(),target=v(),axis=v(),bend=v(),elbow=v()
const a=v(),b=v(),parent=new T.Quaternion(),swing=new T.Quaternion(),gunRotation=new T.Quaternion()
function aim(bone,origin,end,next){
 bone.parent.getWorldQuaternion(parent).invert()
 a.subVectors(end,origin).normalize().applyQuaternion(parent)
 b.subVectors(next,origin).normalize().applyQuaternion(parent)
 bone.quaternion.premultiply(swing.setFromUnitVectors(a,b))
 bone.updateMatrixWorld(true)
}
function bindGrip(actor,wrist,fit,relative){
 const bone=actor.bones[wrist],gun=actor.gun
 const point=v().fromArray(fit)
 if(relative)point.add(gun.worldToLocal(bone.getWorldPosition(v())))
 const rotation=gun.getWorldQuaternion(new T.Quaternion()).invert().multiply(bone.getWorldQuaternion(new T.Quaternion()))
 const idle=rotation.clone()
 rotation.premultiply(new T.Quaternion().setFromEuler(new T.Euler(...fit.slice(3,6))))
 const fingers=actor.bones.slice(wrist+1,wrist+10).map(f=>f.quaternion.clone())
 if(fit.length>=12){
  // Convert each correction into the palm frame before moving the wrist.
  for(const [joint,start] of [[3,6],[6,9]]){
   const turn=new T.Quaternion().setFromEuler(new T.Euler(...fit.slice(start,start+3)))
   fingers[joint].premultiply(idle.clone().invert().multiply(turn).multiply(idle))
  }
 }
 // Open the index finger and thumb around the wider wooden handguard.
 if(fit===ak||fit===arctic||fit===ctAK){
  const across=v().set(0,1,0).applyQuaternion(rotation.clone().invert())
  fingers[3].premultiply(new T.Quaternion().setFromAxisAngle(across,-.18))
  fingers[6].premultiply(new T.Quaternion().setFromAxisAngle(across,fit===ctAK ? .28 : .18))
 }
 return {wrist,point,rotation,fingers}
}
// Solve from the animated shoulder using the original elbow as pole.
// Keep the hand rigid in weapon space, including the finger curl.
function attach(actor,{wrist,point,rotation,fingers}){
 const bones=actor.bones,upper=bones[wrist-2],lower=bones[wrist-1],palm=bones[wrist]
 root.setFromMatrixPosition(upper.matrixWorld)
 middle.setFromMatrixPosition(lower.matrixWorld)
 hand.setFromMatrixPosition(palm.matrixWorld)
 target.copy(point).applyMatrix4(mountWorld)
 const l=root.distanceTo(middle),r=middle.distanceTo(hand)
 const d=T.MathUtils.clamp(root.distanceTo(target),Math.abs(l-r)+.001,l+r-.001)
 axis.subVectors(target,root).normalize()
 bend.subVectors(middle,root)
 bend.addScaledVector(axis,-bend.dot(axis)).normalize()
 const offset=(l*l+d*d-r*r)/(2*d)
 elbow.copy(root).addScaledVector(axis,offset).addScaledVector(bend,Math.sqrt(Math.max(0,l*l-offset*offset)))
 aim(upper,root,middle,elbow)
 hand.setFromMatrixPosition(palm.matrixWorld)
 aim(lower,elbow,hand,target)
 lower.getWorldQuaternion(parent).invert()
 palm.quaternion.copy(parent).multiply(gunRotation).multiply(rotation)
 for(let j=0;j<9;j++)bones[wrist+j+1].quaternion.copy(fingers[j])
 palm.updateMatrixWorld(true)
}

// Release the grip over the first six reload ticks and recover it
// over the last six. Leave magazine handling to the authored clip.
const original=Array.from({length:12},()=>new T.Quaternion())
function blendGrip(actor,grip,weight){
 const start=grip.wrist-2
 if(weight<1)for(let i=0;i<12;i++)original[i].copy(actor.bones[start+i].quaternion)
 attach(actor,grip)
 if(weight<1)for(let i=0;i<12;i++)actor.bones[start+i].quaternion.slerp(original[i],1-weight)
}
const mountWorld=new T.Matrix4()
export function createGrips(library,sample,armType){
 // Reference poses are shared across actors, independent of which
 // frame or action was first visible to this client.
 const body=new T.Group(),bones=library.parents.map(()=>new T.Bone())
 library.parents.forEach((p,i)=>(p<0?body:bones[p]).add(bones[i]))
 const gun=new T.Group(),reference={bones,gun}
 gun.matrixAutoUpdate=false
 bones[45].add(gun)
 const cache=new Map()
 function prepare(code,fit,left,relative){
  const mount=new T.Matrix4().fromArray(library.weapons[code][0])
  gun.matrix.copy(mount)
  sample(bones,'idle_upper_'+armType(code.replace('_sil','')),0)
  body.updateMatrixWorld(true)
  const grips=[bindGrip(reference,18,left,relative),bindGrip(reference,31,fit,true)]
  const entry={mount,grips}
  cache.set(fit,entry)
  return entry
 }
 return function applyGrip(actor,state,code){
  actor.curl=0
  if(!library.weapons[code])return
  const key=code.replace('_sil','')
  const model=state.model??state.style?.models?.[state.team]??Math.floor((state.id??0)/2)%4
  // Standard, padded CT, then Arctic.
  const shape=state.team?(model===1||model===3?1:0):(model===2?2:0)
  const fit=trigger[key]?.[shape]
  const left=key==='ak47'?akSupport[shape]:key==='m4a1'?(shape?padded:m4):support[key]
  if(!fit)return
  const weight=state.reload?1-T.MathUtils.smoothstep(Math.min(state.reload,reloadTicks(key,state,state.shells)-state.reload),0,6):1
  if(!weight)return
  actor.curl=fit[12]*weight
  const {mount,grips}=cache.get(fit)||prepare(code,fit,left,!support[key])
  actor.bones[9].updateWorldMatrix(true,true)
  mountWorld.multiplyMatrices(actor.bones[45].matrixWorld,mount)
  gunRotation.setFromRotationMatrix(mountWorld)
  for(const grip of grips)blendGrip(actor,grip,weight)
 }
}
