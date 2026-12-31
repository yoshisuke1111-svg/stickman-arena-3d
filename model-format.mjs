// Only self-contained binary glTF models. No external URLs or remote scripts.
export const MAX_MODEL=1572864
export function inspectModel(data){
let a=data instanceof Uint8Array?data:new Uint8Array(data),v=new DataView(a.buffer,a.byteOffset,a.byteLength)
if(a.length<20||a.length>MAX_MODEL||v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==a.length)throw Error('GLB形式・1.5MB以内のモデルを選んでください')
let n=v.getUint32(12,true);if(n<2||n+20>a.length||v.getUint32(16,true)!==0x4e4f534a)throw Error('モデルが壊れています')
let json=JSON.parse(new TextDecoder().decode(a.subarray(20,20+n)).trim())
if(!json.asset||json.asset.version!=='2.0'||(json.nodes||[]).length>500||(json.meshes||[]).length>200||(json.images||[]).length>24||!(json.meshes||[]).length)throw Error('モデルの構成に対応していません')
for(let o of [...(json.buffers||[]),...(json.images||[])])if(o.uri)throw Error('外部参照のないGLBにしてください')
let total=0;for(let m of json.meshes)for(let p of m.primitives||[]){let acc=json.accessors?.[p.attributes?.POSITION];if(!acc||!Number.isInteger(acc.count)||acc.count<0)throw Error('モデルの頂点が不正です');total+=acc.count}
if(total>140000)throw Error('モデルが重すぎます（頂点14万以下）')
if((json.animations||[]).length>30)throw Error('アニメーションが多すぎます')
return json
}
