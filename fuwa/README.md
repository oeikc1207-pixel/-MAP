# ふわ

- `dist/index.html` … キャラだけのページ
- `dist/room.html` … ふわの部屋（作りかけ。今は部屋を見るだけ）

## キャラ

`dist/index.html` をブラウザで開くと見られる。ドラッグで回転、ホイールやピンチで拡大。

| 場所 | 中身 |
|---|---|
| `src/dims.js` | 顔のパーツの位置、骨の位置 |
| `tools/shape.mjs` | 体とコートの形（距離関数）、骨の重み |
| `tools/scarf.mjs` | マフラーの巻き方と編み目 |
| `tools/bake.mjs` | 形 → メッシュ → 毛の根元の配置 → `assets/fuwa.bin` |
| `src/data.js` | 毛の色・太さ・ばらつき（`FUR`） |
| `src/shaders.js` | 毛・地肌・ウール・編み糸・顔・目の光の計算 |
| `src/light.js` | 照明（`LIGHT`） |
| `src/fuwa.js` | 全部を組み立てる `createFuwa()`。裏側の毛もここで外す |
| `src/main.js` | カメラ、距離ごとの本数、画面への出力 |

```
npm install
npm run bake    # 形や毛の生え方を変えたとき（約30秒）
npm run build   # dist/index.html を作る
```

`shots/` は仕上がりの画像（2倍解像度・毛11万本・8枚重ね）。

動かすときは `fuwa.rig.byName.armL.rotation.z = 0.9` のように骨を回して `fuwa.dirty()` を呼ぶ。
骨: root, hips, spine, chest, head, arm/fore/hand の L・R, leg/foot の L・R, tailL1・2 / tailR1・2（マフラーの2本の垂れ）, skirtF/B/L/R（コートのすそ）

## 毛の配分
11万本のうち、頭・手・足に9.2万本。コート（ウール）とマフラーは表面の毛羽だけで、0.9万本ずつ。コートの質感は `feltFrag` の模様で出している。

## 腕の作り方
腕を胴に密着させたまま形にすると、そでと胴が1枚の布になって、腕を上げた時に裂ける。だから `tools/shape.mjs` の `LIFT` だけ腕を開いた姿勢で形を作り、`poseBack()` で閉じて「腕を下ろした姿」を基本にしている。

## 軽さの工夫
- 動かしている間は画質を落とす（`src/main.js` の `LEVELS`）。止まると元の画質に戻し、絵を重ねてなめらかにする
- `adapt()` がコマ数を見て、`LEVELS` の段を自動で選ぶ
- 影は、専用の粗い体（`pPos` など）と少しの毛だけで作る
- スマホは `lite` で、毛と編み目1つあたりの三角形を減らす

## 部屋（`src/room/`）
| 場所 | 中身 |
|---|---|
| `furniture.js` | 家具12種のカタログ（形・4色ずつ・当たり判定） |
| `world.js` | 床・壁・窓・カーテン・時計、部屋の光の計算、昼/夕方/夜の設定（`HOURS`） |
| `room.js` | 組み立て、家具の並び（`DEFAULT`）、カメラ、描く回数の調整 |

家具の影と「まわりの暗さ」は、家具を動かした時だけ計算する（`refresh()`）。さわって10秒たつと描く回数を15回/秒に減らし、画面を離れると止まる。

画像を撮る: `node tools/roomshot.mjs 出力先 名前=day,whole 名前=night,near`
