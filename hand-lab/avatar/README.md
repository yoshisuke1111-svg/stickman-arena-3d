# 花霞アバター 3D

「身支度」から「3Dモデル保存 (.glb)」で現在の外見と5つの動作を持ち出せます。GLBはメートル単位、Yが上、正面は+Z、原点は両足の間。21ボーンのスキン付きメッシュです。VRM専用の表情・揺れ物などの拡張はありません。

## 別の Three.js ゲームでの利用

外見を再編集するゲームには rig.mjs と avatar.mjs を同じディレクトリにコピーします。下の例では Three.js r160 を T として読み込み済みとします。

```js
import {createAvatar} from './rig.mjs'
import {readAvatar,dimensions} from './avatar.mjs'
const settings=readAvatar()
const actor=createAvatar(T,settings)
scene.add(actor.root)
const {height,radius}=dimensions(settings)
actor.root.position.set(x,ground,z)
actor.root.rotation.y=yaw
actor.update(seconds,'歩行',0)
```

毎フレーム update(経過秒, 動作名, 開口量0〜1) を呼びます。動作名は待機・歩行・走行・手振り・着席。独自の動作は update の後で actor.joints.Head などを調整します。アニメーションクリップは actor.clips()、破棄は actor.dispose()。WebGL2 を使えない場合は software.mjs の softwareAvatar(T) が返す描画関数に 2D コンテキスト、actor、カメラを渡せます。簡易描画では照明を省略します。

端末内の保存キーは hana-avatar-v1。異なるサイト間では JSON を書き出し、version が 1 であることを確認して createAvatar(T,data.avatar) に渡します。音量連動を使う場合は voice.mjs の voiceInput(button) が返す関数を毎フレーム呼び、開口量を取得します。マイクの入力音声は送信・録音しません。

## 動作検査

Three.js をインストールした環境で node test.mjs を実行。第1引数に three.module.js の絶対パスを指定する方法もあります。体型12通りでスキン・動作・座標・簡易描画の正面、側面、背面を検査します。

## 外見設定 v4

編集項目は顔・瞳・髪・服・装飾・体格の6タブ、計54個。以前の JSON では不足する値を normalize が補います。新しい外見を試すには「コーデ例」から宵月・花霞・薄氷・若葉を選びます。体格は維持し、その他の項目は入れ替わります。端末の保存内容は「保存して里へ」を押すまで変わりません。

GLB には選択時点の形と頂点色、骨格、動作が入ります。後から再編集する場合は JSON も保管してください。布や髪はボーンに沿って動きます。物理シミュレーションは使っていません。
