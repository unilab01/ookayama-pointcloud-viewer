# Ookayama Point Cloud Viewer

大岡山キャンパス周辺を 2026-11-08 に走行したロボットの LiDAR 地図（FAST-LIO）に、カメラ画像から色を付けた点群のブラウザ用ビューアです。
6,000 万点（2 cm 格子の 1.02 億サーフェルから間引き）を八分木で段階的に読み込みます。

- 回転: ドラッグ / 平行移動: 右ドラッグ / ズーム: ホイール / ダブルクリックで注視点を設定
- Fly モード: WASD で移動、Q/E で上下、Shift で高速
- スマホ: 1 本指で回転、2 本指で移動・ズーム

A browser viewer for a coloured LiDAR map of the Ookayama area (robot run, 2026-11-08): 60 M points, progressive octree LOD, orbit / fly / touch controls.
Built with [three.js](https://threejs.org/) (MIT, see vendor/LICENSE).

## スマホ向けの軽量版: [mobile/](https://unilab01.github.io/ookayama-pointcloud-viewer/mobile/)

下の colormap/ と同じ地図（照明補正版）を 47 cm ごとにまとめ、東京科学大学 大岡山キャンパス（OSM relation 1422843）の外の建物を除いた 531 万点（約 43 MB）。キャンパスを通る道路・線路は残しています。直下のビューア（three.js）と同じ形式で、データはこのリポジトリの mobile/data にあります。

## つくば: [tsukuba/](https://unilab01.github.io/ookayama-pointcloud-viewer/tsukuba/)

つくばチャレンジ 2026 本走コースを 12/4〜6 に走った 6 走行を RTK FIX で統合し、カメラ画像から面の色を付けた地図（2026-12-09 版）。ロボットと一緒に動いた人や物の跡（経路の上や脇に浮いた点）を消し、色の付いた点を 6 cm ごとに平均した 7732 万点。表示は colormap/ と同じ Potree 1.8.2（colormap/potree を共用）で、点群データは [tsukuba-pointcloud-data-20261207](https://github.com/unilab01/tsukuba-pointcloud-data-20261207) の GitHub Pages から読み込みます。

スマホ向けの軽量版: [tsukuba/mobile/](https://unilab01.github.io/ookayama-pointcloud-viewer/tsukuba/mobile/)（同じ地図を 25 cm ごとにまとめた 408 万点、約 36 MB。mobile/ と同じ three.js ビューアで、データはこのリポジトリの tsukuba/mobile/data にあります）。

## 新しいページ: [colormap/](https://unilab01.github.io/ookayama-pointcloud-viewer/colormap/)

11/08 と 11/21 午後の 8 走行を RTK FIX で統合し、床の二重をそろえた地図に色を付け、照明の色かぶりを割り戻したもの（2026-11-30 版。11/21 16:33 の走行の RTK FIX が途切れてずれていた区間を除き、壁の二重を解消。色の付いた点を 13 cm、色の付かなかった点を 25 cm ごとに平均した 5887 万点、Potree 1.8.2 で表示）。点群データは [ookayama-pointcloud-data-20261108](https://github.com/unilab01/ookayama-pointcloud-data-20261108) の GitHub Pages から読み込みます（このサイトの 1 GB 制限のため分けています）。Potree は BSD-2-Clause（colormap/potree/LICENSE）。
