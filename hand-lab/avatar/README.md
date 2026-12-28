# 花霞の里の VRM

「花霞 VRM」は VRoid Project（pixiv Inc.）の HairSample_Female、HairSample_Male、β版 AvatarSample 2〜4、Base_Male、Base_Female（CC0）をベースにしています。スマホ向けにテクスチャを縮小し、配色・顔・髪と服の形・揺れの調整を追加しました。

- [公式のモデル別利用条件](https://vroid.pixiv.help/hc/en-us/articles/4402614652569)
- [配布元](https://handy.moe/3d/hair-sample-female/) ・ [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- [three-vrm](https://github.com/pixiv/three-vrm) MIT、Three.js r160 とともに CDN から読み込みます。

## 別のゲームで使う

花霞 VRM の「VRM出力」で形状とテクスチャ、ばね設定を含む VRM 0.x を保存できます。身長・体幅や表情、歩行などアプリ側の制御、回転速度の制限は VRM に含まれません。編集用の設定は JSON に保存してください。

ゲーム側で同じ制御を使う場合は vmodel.mjs、assemble.mjs、wardrobe.mjs と ../models/ の全 vrm.gz を同じ位置関係に置き、index.html と同じ three の importmap を設定します。

```js
import {loadVRM,preset} from './vmodel.mjs'
const rig=await loadVRM(T,'sample',preset)
scene.add(rig.root)
// フレームごとに位置と向きを更新した後に呼ぶ
rig.update(seconds,'歩行',mouth)
```

持ち込みモデルには loadVRM(T,'file',config,file) を使用します。VRM 本体は端末内の IndexedDB に1件のみ保存し、サーバーにはアップロードしません。外部参照のない48MB以下のモデル用です。髪・服の分類はボーンやマテリアルの名前に依存し、モデル固有の形状調整と再配布用出力は無効です。

## 揺れの検証

身支度のブラウザコンソールで次を実行します。24・30・60 fps で6秒ずつ、走行、旋回、停止を再現し、局所回転差（ラジアン）を集計します。

```js
await (await import('./motion-test.mjs')).check()
```

## 着せ替え

素体は花霞、ハル、ビビ、ヴィータ、ヴィクトリアの5種です。素体を選ぶと対応する衣装が適用されます。服タブの7種には首から下の体格と靴も含まれます。顔と髪の形状編集は花霞、裾の編集はフレア専用です。花霞のキャラ・髪とフレアの服には各21通りのアレンジがあります。

配布元は https://handy.moe/3d/ の hair-sample-female、hair-sample-male、bibi、vita、victoria-rubin、base-male、base-female です。assemble.mjs はこの7種専用で、設定の base（0〜4）と suit（0〜6）を変えるときは loadVRM を再実行します。組み合わせ時は元の顔の表情と髪のボーンを保持し、衣装側の骨格寸法・メッシュ・揺れを読み込みます。選択画像は実際の表示から作成した例です。持ち込んだモデルには専用の形状や衣装を適用しません。

node avatar/test.mjs で、髪と衣装のメッシュの違い、有限座標、保存設定の復元を確認できます。
