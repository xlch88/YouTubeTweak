<h1 align="center">
  <a href="https://youtweak.org/ja.html"><img src="images/banner.svg" width="100%" alt="YouTweak" /></a>
</h1>

<p align="center">
  <a href="../../README.md">English</a> · <a href="../zh-cn/README.md">简体中文</a> · <strong>日本語</strong>
</p>

<p align="center">
  <strong>YouTube・YouTube Music のオープンソース拡張機能</strong><br />
  概要欄は動画の下に。再生速度はチャンネルごとに。字幕は原文と訳文を並べて。
</p>

<p align="center">
  <a href="https://chromewebstore.google.com/detail/malfbchbmmlhkjjbepjodfkmnbngckoi?hl=ja"><img src="../en/images/install-chrome.svg" width="23%" alt="Chrome ウェブストアから YouTweak を追加" /></a>
  <a href="https://microsoftedge.microsoft.com/addons/detail/eebgfpfoggpnfolkknkdkbjkbejdoedg?hl=ja-JP"><img src="../en/images/install-edge.svg" width="23%" alt="Microsoft Edge アドオンから YouTweak を追加" /></a>
  <a href="https://addons.mozilla.org/ja/firefox/addon/youtube-tweak/"><img src="../en/images/install-firefox.svg" width="23%" alt="Firefox に YouTweak を追加" /></a>
  <a href="https://apps.apple.com/jp/app/youtweak/id6788401713"><img src="../en/images/install-safari.svg" width="23%" alt="Mac・iPad の Safari 向けに App Store から YouTweak を入手" /></a>
</p>

<p align="center">
  <strong><a href="https://youtweak.org/demo/?lang=ja-JP">デモで試す</a></strong> ·
  <a href="FUNCTIONS.md">機能ガイド</a> ·
  <a href="CHANGELOG.md">更新履歴</a> ·
  <a href="help/apple-privacy.md">プライバシー</a> ·
  <a href="https://github.com/xlch88/YouTweak/issues">不具合の報告・要望</a>
</p>

上のアイコンからお使いのブラウザーに拡張機能を追加し、YouTube のタブを再読み込みしてください。設定はツールバーから開けます。日本語に切り替えるには「全般 → 環境設定 → [表示言語](FUNCTIONS.md#general-language-switch)」を選びます。

インストール前に、サンプルデータを使って設定を試せます。**デモでの変更は、実際の YouTube やインストール済みの拡張機能には反映されません。**

<details>
<summary><strong>Mac・iPad の Safari で使う</strong></summary>

App Store ではカチンコのアイコンが Safari 版の目印です。

**YouTweak は中国本土以外の App Store で配信しています。**

1. [日本の App Store から YouTweak を入手](https://apps.apple.com/jp/app/youtweak/id6788401713)し、アプリを開きます。
2. 案内に従って Safari で拡張機能を有効にし、YouTube へのアクセスを許可します。iPad では[画像付きの設定手順](help/ios.md#safari-enable)もご覧ください。
3. Safari で YouTube を開きます。拡張機能が動作するのはブラウザー上の YouTube です。YouTube 公式アプリの再生には影響しません。

Safari 版のアップデートは、ほかのブラウザー版より遅れることがあります。

</details>

## どんなときに便利？

**概要欄はやっぱり動画の下がいい。** 右側に移動した概要欄をプレーヤーの下に戻せます。おすすめのサムネイルだけ小さくしたいときも、[ロールバック](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.rollback.title)で項目ごとに切り替えられます。

**長時間の配信をアーカイブで見たい。** 雑談は 1.5 倍速で聴いて、歌が始まったらボタンひとつで等速に戻せます。コメント欄までスクロールするときは動画を小窓に移せます。気に入った場面を友だちに送るなら、[再生位置付きの URL をコピーするキー](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.shortcuts.title)を決めておくと便利です。

**ゲームをクリアするまで、ネタバレは避けたい。** 「ラスボス」「エンディング」などの言葉を[フィルターに登録](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.filters.name)すると、その言葉を含むタイトルの動画やコメントを隠せます。クリアしたら、登録したルールを一時停止するだけです。

気になる項目を開くと、設定手順と画面例が表示されます。画像をクリックすると、日本語のデモで該当する設定画面が開きます。画面例を参考に、スイッチや数値を変えてみてください。

<details>
<summary><strong>以前のレイアウトに戻す</strong>　概要欄、おすすめ、タイトルの書体、サイドバーを個別に変更</summary>

「その他 → ロールバック」で、戻したい項目だけをオンにします。

- 「以前の動画説明欄に戻す」をオンにすると、概要欄がプレーヤーの下に戻ります。
- 「以前のおすすめ一覧に戻す（小さいサムネイル）」をオンにすると、右側の一覧により多くの動画が収まります。
- タイトルのフォントとサイドバーも、それぞれ以前のデザインに戻せます。下の例では、タイトルのフォントだけは今のままです。

[![概要欄を動画の下に戻し、おすすめを小さいサムネイルに変更。以前のサイドバーも有効にしたプレビュー](images/rollback.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.rollback.title)

[各スイッチ](FUNCTIONS.md#other-rollback)の横の日付は、対象となる YouTube のデザイン変更時期です。実際の表示はウィンドウの大きさや、アカウントに適用されているレイアウトによって変わります。

ホームのサムネイルが大きすぎるときは、「その他 → 1 行の動画数」で「ホームのおすすめ動画の1行あたりの数を固定する」をオンにします。スライダーを動かして、いつも使う画面で見やすい大きさを探してみてください。

[![ホームのプレビューで、おすすめ動画を 1 行に 6 本ずつ並べた例](images/home.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.index.title)

[1 行に 1～15 本](FUNCTIONS.md#other-home-video-per-row)の範囲で指定できます。ウィンドウの幅が狭いと、指定した本数が収まらないことがあります。

</details>

<details>
<summary><strong>配信のアーカイブを見る</strong>　倍速を使い分ける、コメントを読む、見どころを共有する</summary>

**解説動画は 1.5 倍速、弾き語りは等速で聴きたいとき**

1. 「プレイヤー → 速度調整」で「再生速度ボタン/スライダーを表示する」をオンにし、よく使う速度を選びます。
2. 「プレイヤー → 再生オプション」で「再生速度を記憶する」と「チャンネルごとに再生速度を記憶する」が両方オンになっていることを確認します。
3. 動画を開き、拡張機能のボタンやスライダーで速度を変えます。次回からは、同じチャンネルだと判別できれば[前回の速度](FUNCTIONS.md#player-speed-button-save)で再生が始まります。

[![速度調整のプレビュー。4 つの速度ボタンとスライダーを有効にし、音楽動画は等速で開始する設定](images/player.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=player&panel=player.playbackSpeed.tips.controls)

「[音楽動画を1×で開始](FUNCTIONS.md#player-speed-button-music)」をオンにすると、YouTube が音楽に分類した動画は、記憶した速度にかかわらず等速で始まります。配信の途中で歌が始まったら、速度ボタンで等速に戻せます。

拡張機能の倍速ボタンを非表示にしても、YouTube 標準の速度メニューやショートカットで変更した速度は記憶されます。

**コメントを読みながら見るには**　[ミニプレーヤー](FUNCTIONS.md#player-mini-player-scroll)は初期設定でオンです。プレーヤーを通り過ぎると動画が小窓に切り替わります。小窓はドラッグで移動でき、四隅をドラッグすると大きさも変えられます。

**「この場面から見て」と伝えたいとき**　「その他 → [ショートカット](FUNCTIONS.md#other-shortcuts-custom)」でカスタムキーボードショートカットを有効にし、「ショートカットを追加」を選びます。使いたいキーを押し、実行アクションに「現在時刻付き動画 URL をコピー」を選んで「追加」を押します。

[![動画の再生位置を含む URL のコピーを U キーに割り当てる設定例](images/shortcut.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.shortcuts.title)

ここでは例として **U** キーを割り当てています。長押ししている間だけの倍速再生、コマ送り、指定秒数のスキップ、コメント欄とページ上部の往復も割り当てられます。キーの重複は登録画面に表示されます。検索欄やコメント欄に文字を入力している間は、単独のキーに割り当てた操作は無効になります。

</details>

<details>
<summary><strong>おすすめとコメントを整理する</strong>　ネタバレ対策、投稿者の非表示、ショートの表示場所</summary>

動画のタイトルとコメントの両方でネタバレを避けるには、「その他 → [フィルター](FUNCTIONS.md#other-filter-rules)」で 2 種類のルールを作ります。

1. 「ルールを追加」で「動画 · タイトルの語句」を選び、「ラスボス」「エンディング」を 1 行に 1 件ずつ入力して追加します。
2. 続いて「コメント · キーワード」を選び、同じ語句を追加します。
3. 下のように 4 件のルールが並びます。攻略動画を探すときだけ、動画のルールをオフにしてコメントのルールを残すこともできます。

[![ラスボスとエンディングを、動画のタイトルとコメントの両方で非表示にする 4 件のルール](images/filters.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.filters.name)

照合するのは翻訳前の原文です。英字の大文字と小文字は区別しません。フィルターで変わるのは自分の画面だけで、コメントが削除されたり、相手のアカウントがブロックされたりすることはありません。

- チャンネルや投稿者は動画やコメントのメニューからも非表示にできます。操作直後なら取り消せます。非表示のコメントは通知から一時的に表示できます。
- コメント欄では、ハンドルの横に[チャンネル名を表示](FUNCTIONS.md#other-comment-nickname)したり、[長いコメントを自動で展開](FUNCTIONS.md#other-comment-auto-more)したりできます。
- ショートは「ホームと検索結果」「再生ページのおすすめ」「サイドバーの入口」の [3 か所を個別に設定](FUNCTIONS.md#other-shorts)できます。[パソコンでショートを見る](FUNCTIONS.md#other-shorts-controls)ときは、字幕を下に移したり、速度調整やスクリーンショットを使ったりできます。
- [チャンネルの商品紹介や評価アンケート](FUNCTIONS.md#other-anti-ad)も非表示にできます。気に入った動画は、保存画面を開いたまま[複数の再生リスト](FUNCTIONS.md#other-multi-save)に追加できます。

</details>

<details>
<summary><strong>海外の動画を日本語で楽しむ</strong>　原語と日本語の字幕を並べて、気になるせりふをメモする</summary>

**英語のインタビューで、訳を読みながら実際の言い回しも確かめたいとき**

1. 「プレイヤー → [字幕翻訳](https://youtweak.org/demo/?lang=ja-JP&tab=player&panel=player.subtitles.priority.title)」の「シンプルモード」で字幕翻訳をオンにします。
2. 「翻訳方式」で「二言語翻訳」を選び、「翻訳先の言語」を日本語にします。「動画に用意された字幕を優先」をオンにすると、動画に日本語字幕がある場合はそちらを使います。
3. YouTube のプレーヤーで英語の字幕をオンにします。元になる字幕が 1 つ以上必要です。自動生成字幕でも使えます。

二言語翻訳を有効にしてから「プレイヤー → [字幕スタイル](FUNCTIONS.md#player-subtitle-style)」で字幕の装飾をオンにします。「副字幕」で「主字幕と同じスタイル」をオフにすると、英語と日本語の文字サイズや色を別々に調整できます。特殊な配置の字幕は元の表示を保ちます。

[![日本語と英語を同時に表示したプレビューと、主字幕・副字幕のフォントや縁取りを選ぶ画面](images/translation.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=player&panel=player.subtitles.style.title)

- [詳細モード](FUNCTIONS.md#player-subtitle-mode)では、主字幕と副字幕でそれぞれ言語の優先順位を決められます。プレーヤーの字幕パネルを有効にすれば、再生中に字幕の切り替えや上下の入れ替えができます。
- [字幕のオン・オフはチャンネルごと](FUNCTIONS.md#player-subtitle-save-status)に、[手動で選んだ字幕言語は動画ごと](FUNCTIONS.md#player-subtitle-save-language)に記憶できます。
- 「翻訳 → コメント」では、[原文の下に訳文を 1 行ずつ表示](FUNCTIONS.md#translate-comment-line-by-line)できます。[タイトルや説明文、概要の翻訳](FUNCTIONS.md#translate)は個別に設定でき、[読める言語を自動翻訳の対象から外す](FUNCTIONS.md#translate-settings-never-translate)こともできます。

**聞き取れなかった一言を、あとで探すには**

「インサイト → [字幕](FUNCTIONS.md#insights-subtitles-export)」で字幕の横にあるダウンロードアイコンを押します。「テキストをコピー」を押すと、時刻を含まない文章だけをメモに貼り付けられます。再生時刻も残したいときは、SRT か VTT を選んで「ダウンロード」を押します。

[![英語字幕の書き出し画面。「原文のみ」と SRT を選択した状態で、コピーとダウンロードが選べる](images/export.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=insights&panel=subtitles)

| 用途                                                 | 形式                  |
| ---------------------------------------------------- | --------------------- |
| 再生時刻を残して、動画プレーヤーや編集ソフトで使う   | **SRT / VTT**         |
| 時刻を省いて、せりふを検索したりノートに貼ったりする | **TXT**               |
| 文字の色や位置、表示タイミングの一部を残す           | **ASS**（単一言語）   |
| YouTube が返した字幕データをそのまま確認する         | **JSON3**（単一言語） |

翻訳に対応した字幕で翻訳先の言語を選べる場合に、翻訳のオプションが表示されます。原文のみ、または訳文のみなら 5 形式すべてに対応しています。原文と訳文を一緒に保存する場合は SRT・VTT・TXT から選びます。

</details>

<details>
<summary><strong>画質と音量を調整する</strong>　4K を優先する、細かい文字を拡大する、映像や音声の仕様を調べる</summary>

「プレイヤー → 再生オプション」で「再生時に画質を自動で切り替える」をオンにし、[優先画質](FUNCTIONS.md#player-quality-auto-switch)を「4K (2160p)」にします。4K が選べない動画では、4K を下回る画質のうち最も高いものを選びます。

| こんなとき                                   | 使える機能                                                                                                                                                                                                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 操作解説の文字が小さくて読めない             | [ホイールでの拡大](FUNCTIONS.md#player-video-zoom-wheel)を有効にすると、最大 4 倍まで拡大してドラッグで見たい場所に移動できます。必要な場面は[スクリーンショット](FUNCTIONS.md#player-function-buttons-screenshot)に残せます。                           |
| 1.25 倍では遅く、1.5 倍では速すぎる          | [0.25～10 倍の速度ボタン](FUNCTIONS.md#player-speed-button-show)から 2 つ以上を選ぶと、その範囲でスライダーやホイールを使って微調整できます。                                                                                                            |
| 声が小さい、動画が変わると急に音が大きくなる | [音量ブースター](FUNCTIONS.md#player-volume-booster-gain)で最大 5 倍まで増幅できます。[音量の均一化](FUNCTIONS.md#player-volume-balance)は動画ごとの音量差を抑えます。音量情報もキャッシュもない場合、解析のため音声全体を読み込むので通信量が増えます。 |
| ダンスの振り付けをまねしたい                 | [左右反転、回転、ページ内全画面](FUNCTIONS.md#player-function-buttons)のボタンを追加できます。使わない[標準ボタン](FUNCTIONS.md#player-button-display-native)は非表示にできます。                                                                        |
| 操作バーが消えても残り時間を把握したい       | [画面表示](FUNCTIONS.md#player-ui)で、動画の下の進行バーや画面の隅の再生時間を表示できます。                                                                                                                                                             |

**画質を変えたら、動きの滑らかさまで変わったのはなぜ？**

「インサイト → [動画画質](FUNCTIONS.md#insights-video-formats)」では、解像度と一緒にフレームレート、コーデック、HDR、ビットレートも確認できます。下のサンプルでは、2160p は VP9 で毎秒 60 フレーム、1080p は H.264 で毎秒 30 フレームです。

[![サンプル動画の 2160p、1080p、720p を比較。再生中の 2160p の行を展開した状態](images/insights.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=insights&panel=videoFormats)

- 海外の動画に日本語の吹き替えがあるかは[音声トラック](FUNCTIONS.md#insights-audio-tracks)で確認できます。[音声形式](FUNCTIONS.md#insights-audio-formats)ではサンプリング周波数やチャンネル数も分かります。
- [言語別のサムネイル・タイトル・説明文](FUNCTIONS.md#insights-language-versions)を見比べたり、[地域別の利用可否](FUNCTIONS.md#insights-regions)や[再生制限](FUNCTIONS.md#insights-restrictions)を確認したりできます。視聴制限の解除はできません。
- 不具合の調査には[プレーヤーや再生ページの生データ](FUNCTIONS.md#insights-raw)も使えます。共有する前に個人情報や一時的な URL を取り除いてください。

</details>

<details>
<summary><strong>YouTube Music で耳コピや歌の練習をする</strong>　音程を保ったままゆっくり聴く、歌詞の訳を読む</summary>

「プレイヤー → 再生オプション」を下にスクロールすると [YouTube Music](FUNCTIONS.md#player-music-controls) の設定があります。初期設定ではすべてオフです。「再生速度を表示」をオンにすると、[YouTube Music](https://music.youtube.com/) の再生バーに速度調整のボタンが表示されます。

[![YouTube Music の再生速度とホイールによる音量調整を有効にし、再生速度と音量を記憶する設定](images/music.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=player&panel=player.playbackOptions&target=music-playback)

- **速いフレーズを耳コピする**　設定で[音程の切り替えボタン](FUNCTIONS.md#player-speed-pitch)を表示し、再生バーの「再生速度に合わせて音程を変える」をオフにしたまま速度を落とすと、元のキーで練習できます。
- **次も同じ音量で聴く**　「ホイールで音量を調整」をオンにすると、音量ボタンの上でホイールを回して微調整できます。再生速度、音量、増幅率は個別に記憶でき、このブラウザーの YouTube Music のサイトデータに保存されます。
- **洋楽の歌詞を読む**　「翻訳 → 再生ページ → 歌詞を翻訳」をオンにします。歌詞のある曲なら、原文と訳文を見比べたり、インサイトから歌詞をコピーしたり書き出したりできます。

</details>

<details>
<summary><strong>見た目と操作を自分好みに整える</strong>　音楽に合わせた表示、カスタム CSS、設定の引っ越し</summary>

「その他 → [ウィジェット](FUNCTIONS.md#other-widgets)」の「オーディオビジュアライザー」では、音に合わせて動くスペクトラムの形や色、向きを選べます。音楽動画だけで表示する設定や、再生速度に合わせて拍を刻む実験的なメトロノームもあります。

[![オーディオビジュアライザーの設定。スペクトラムの形、配色、向き、最大の高さを選べる](images/spectrum.webp)](https://youtweak.org/demo/?lang=ja-JP&tab=other&panel=other.widgets.title&target=other.widgets.club)

- **作業用 BGM**　[「動画が一時停止しました。視聴を続けますか？」という確認](FUNCTIONS.md#player-other-nonstop)に拡張機能が自動で応答するように設定できます。
- **外観**　[ロゴ横の地域表記](FUNCTIONS.md#other-appearance-logo-country-code)を変えたり、YouTube と YouTube Music で[カスタム CSS](FUNCTIONS.md#other-custom-css-inject)の有効・無効を別々に切り替えたりできます。
- **試験運用機能**　現在のページと未ログイン時の[実験フラグ](FUNCTIONS.md#other-experiments-flags)を比較できます。変更後に表示が崩れたら、[そのサイトの実験フラグをリセット](FUNCTIONS.md#general-config-reset-experiments)できます。
- **ブラウザーを乗り換えるとき**　「全般 → 設定の管理 → [設定をエクスポート](FUNCTIONS.md#general-config-export)」から JSON ファイルを保存します。「記憶データもエクスポート」にチェックを入れると、チャンネル別の再生速度や字幕の選択も引き継げます。[インポート時](FUNCTIONS.md#general-config-import)は、保存済みのデータを上書きする前に変更内容を確認できます。

</details>

## プライバシー

- **設定の保存先**　設定や再生速度などの記憶データは、ブラウザーのローカルストレージまたは同期ストレージに保存されます。動画ごとに選んだ字幕言語は、そのブラウザー内だけに保存されます。
- **オンライン翻訳**　翻訳を有効にすると、対象のタイトル、説明文、コメント、字幕、歌詞などがブラウザーから Google 翻訳に直接送信されます。翻訳をスキップする言語かどうかを判定するために、先に原文を送る場合もあります。送信したくない項目は翻訳をオフにしてください。
- **利用状況の統計は初期設定でオフです。** この項目がある場合は「全般 → 利用状況の統計」で送信内容を確認し、いつでも停止できます。共有する場合は、ランダムな識別子、拡張機能のバージョン、ブラウザー、OS、表示言語などの基本情報だけにするか、一部の機能設定も含めるかを選べます。
- 統計に視聴履歴、動画 ID、アカウント情報、再生速度や字幕の記憶データ、フィルターの語句、カスタム CSS の本文は含まれません。プライベートブラウジング中は統計を送信しません。統計の送信先 `analytics.youtweak.org` をブロックしても、ほかの機能は利用できます。

[プライバシーポリシーで権限の用途や通信先を確認する](help/apple-privacy.md)

## 不具合の報告・ご要望

YouTube は画面の変更を段階的に公開するため、同じ動画でもアカウントによって表示が異なることがあります。[既存の Issue を検索](https://github.com/xlch88/YouTweak/issues)し、同じ報告が見つからなければ[新しい Issue を作成](https://github.com/xlch88/YouTweak/issues/new/choose)してください。

「ホームでは動くが検索結果では動かない」「通常の動画では使えるがショートでは使えない」など、どの画面で何が起きるかに加えて、ブラウザーと拡張機能のバージョン、該当する設定、再現手順をお知らせください。スクリーンショットを添える際は、アカウント名などの個人情報を隠してください。

- **更新情報**　[日本語の更新履歴](CHANGELOG.md)と [GitHub Releases](https://github.com/xlch88/YouTweak/releases/latest) で変更点や配布ファイルを確認できます。ストアによって公開時期が異なります。
- **コミュニティ**　使い方の相談は [Telegram グループ](https://t.me/YouTubeTweak)へ。リリースのお知らせは[告知チャンネル](https://t.me/YTTweak)で配信しています。
- **日本語の改善**　分かりにくい表現を見つけたら、設定画面のどこにあるかを添えてお知らせください。[日本語の言語ファイル](../../src/assets/i18n/ja-JP.json)への修正も歓迎します。

### ローカル開発

Node.js 24 と npm を用意し、リポジトリのルートで次のコマンドを実行します。

```sh
npm i
npm run dev
```

Chrome では `.output/chrome-mv3-dev` をパッケージ化されていない拡張機能として読み込みます。Windows で `npm run dev:chrome` を実行すると、専用プロファイルで Chrome がデバッグポート `9336` を使って起動し、YouTweak が未インストールの場合は自動で読み込みます。起動時に毎回開発版の拡張機能を再読み込みし、両方のコンテンツスクリプトの登録が完了してからテスト動画を開きます。必要なコマンドに対応していない場合は `chrome://extensions` から手動で読み込んでください。開発中はターミナルを開いたままにします。

Firefox で開発する場合は、`npm run dev:firefox` を実行します。専用プロファイルで Firefox が起動し、拡張機能が一時的に読み込まれます。Firefox DevTools のリモートデバッグプロトコル（RDP）はローカルの `127.0.0.1:9337` でのみ TCP 接続を受け付けます。手動で読み込む場合は `npm run dev:firefox -- --no-open` を実行し、`about:debugging` で `.output/firefox-mv2-dev/manifest.json` を選択します。

Chrome と Firefox を同時にデバッグするには、別々のターミナルでそれぞれのコマンドを実行します。Vite は `3000` または `YTT_DEV_PORT` で指定した番号から順に空きポートを探します。ビルド設定を変更すると、ブラウザーを開いたまま Vite が再起動します。

`dev`、`dev:firefox`、`dev:safari` では、`npm run dev:firefox -- --host localhost --port 3100` のように Vite の待ち受けアドレスと開始ポートを指定できます。`dev:chrome` の `--port` は Chrome のデバッグポートを指定します。Vite の開始ポートには `YTT_DEV_PORT` を使います。

<details>
<summary><strong>自分でビルドしてブラウザーに読み込む</strong>　Chrome・Edge・Firefox・Safari</summary>

依存パッケージのインストール後、使いたいブラウザーのコマンドを実行します。ビルドした拡張機能を使うだけなら、開発サーバーを起動する必要はありません。

- **Chrome**　`npm run build` を実行します。`chrome://extensions` でデベロッパー モードをオンにし、「パッケージ化されていない拡張機能を読み込む」から `.output/chrome-mv3` を選びます。
- **Edge**　`npm run build:edge` を実行します。`edge://extensions` で開発者モードをオンにし、展開済みの拡張機能として `.output/edge-mv3` を読み込みます。
- **Firefox**　`npm run build:firefox` を実行します。`about:debugging` の「この Firefox」から `.output/firefox-mv2/manifest.json` を[一時的なアドオンとして読み込みます](https://extensionworkshop.com/documentation/develop/temporary-installation-in-firefox/)。Firefox を再起動したら、もう一度読み込んでください。
- **Mac の Safari**　`npm run build:safari` を実行します。「Safari → 設定 → デベロッパ」で[一時的な機能拡張を追加](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension)し、`.output/safari-mv2` を選びます。Xcode は不要です。Safari の終了後、または 24 時間後に再度読み込んでください。iPad ではこの方法は使えません。

Chrome にフォルダーから直接読み込む場合、署名用の秘密鍵は不要です。鍵が見つからない場合、`npm run build` は CRX への署名をスキップし、`.output/chrome-mv3` にビルド結果を残して正常に終了します。有効な鍵があれば、署名済みの CRX ファイルも生成します。

</details>

### コントリビューターとスター数の推移

コードの提供、不具合の報告、動作確認、[翻訳](../TRANSLATORS.md)にご協力くださった皆さん、ありがとうございます。

<a href="https://github.com/xlch88/YouTweak/graphs/contributors"><img src="https://contrib.rocks/image?repo=xlch88/YouTweak" alt="YouTweak のコントリビューター一覧" /></a>

<a href="https://star-history.com/#xlch88/YouTweak&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=xlch88/YouTweak&amp;type=Date&amp;theme=dark" />
    <img width="100%" src="https://api.star-history.com/svg?repos=xlch88/YouTweak&amp;type=Date" alt="GitHub での YouTweak のスター数の推移" />
  </picture>
</a>

---

<p align="center">
  <a href="https://youtweak.org/ja.html">公式サイト</a> · <a href="../../LICENSE">GPL-3.0-only</a> · <a href="../THIRD_PARTY_NOTICES">サードパーティに関する表記</a><br />
  YouTweak は独立したオープンソースプロジェクトです。YouTube や Google との提携関係はありません。
</p>
