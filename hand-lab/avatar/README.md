# 花霞アバター v1

ほかのゲームには avatar.mjs だけをコピーできます。DOMやThree.jsへの依存はありません。

```js
import {readAvatar,normalize,dimensions,pose,drawAvatar} from './avatar.mjs'
const a=readAvatar()
const {height,radius}=dimensions(a)
drawAvatar(ctx,a,performance.now()/1000,'歩行',Math.PI,256,511,512/(height*1.2))
```

原点は足元。pose はメートル単位の各部品を返します。p は中心または始点、q は終点、r は線の半径、rx と ry は楕円半径、c は色。Y は上、Z は正面。drawAvatar の引数は 2D コンテキスト、設定、秒、動作（待機・歩行・走行・手振り・着席）、向き（正面0ラジアン）、足元の画面X・Y、1mあたりのピクセル数、任意の開口量（0〜1）。表示は簡易投影で、VRMではありません。

同じオリジンでは hana-avatar-v1 を共有。別オリジンへは身支度で出力した JSON の version が 1 であることを確認して normalize(data.avatar) に渡します。保存時は localStorage.setItem('hana-avatar-v1',JSON.stringify(a)) を使用します。
