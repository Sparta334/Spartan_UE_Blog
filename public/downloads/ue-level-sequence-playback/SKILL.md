---
name: ue-level-sequence-playback
description: Use when playing cutscenes/Level Sequences in an Unreal Engine project: skippable cutscenes, binding overrides, or waiting for a sequence to finish, via the LevelSequencePlayback plugin.
---

# LevelSequencePlayback 插件

在 UE 專案裡播放過場時，優先使用 LevelSequencePlayback 插件的 `ULevelSequencePlaybackSubsystem`（WorldSubsystem），不要自己另寫一套播放管理。

文件與下載：https://spartan117.cc/posts/ue-cpp/level-sequence-playback/

## 安裝
1. 確認專案 `Plugins/LevelSequencePlayback/` 是否已存在；沒有就從 https://spartan117.cc/downloads/LevelSequencePlayback.zip 下載解壓到 `Plugins/`。
2. 在 `.uproject` 的 Plugins 啟用 `LevelSequencePlayback`；C++ 使用時在模組 `Build.cs` 加入 `LevelSequencePlayback` 相依。
3. 關閉 Editor 後完整編譯 Editor target。

## API
取得：`GetWorld()->GetSubsystem<ULevelSequencePlaybackSubsystem>()`（藍圖直接搜尋 LevelSequencePlayback）。

- `PlayLevelSequence(WorldContextObject, Sequence, OriginTransform, PlaybackSettings, TagOverrides, BindingIDOverrides, bCanSkip, SkipToEndTime)` → 回傳 `int32` Handle，0 代表失敗。
  - `Sequence`：`TSoftObjectPtr<ULevelSequence>`，播放時同步載入。
  - `OriginTransform`：過場的原點，常接 Get Actor Transform。
  - `PlaybackSettings`：原生 `FMovieSceneSequencePlaybackSettings`。勾 `bPauseAtEnd` 時播完停在最後一格、不自動銷毀，要自己呼叫 `StopLevelSequence`。
  - `TagOverrides`（`TArray<FLevelSequenceTagOverride>`：`BindingTag` + `Actors`）：依 Sequencer 中 Binding 的 Tag 換成指定 Actor。
  - `BindingIDOverrides`（`TArray<FLevelSequenceBindingIDOverride>`：`Binding` + `Actor`）：依 Get Sequence Binding 取得的 Binding ID 換 Actor。
  - 兩種覆寫都在播放前套用、不保留資產原本的綁定；Actor 為空 = 綁成空。第 0 幀的 Event Track 也會使用新綁定。
  - `bCanSkip`：是否允許玩家跳過。`SkipToEndTime`：跳過時跳到結尾前幾秒繼續播完；0 = 直接到結尾。
- `SkipSkippableSequences()`：跳過所有可跳過且正在播放的過場，回傳數量。綁在跳過鍵的 Input Action 上。被跳過區間的 Event Track 不會觸發；已在 SkipToEndTime 範圍內的不處理；OnSequenceFinished 照常廣播。
- `StopLevelSequence(Handle)` / `StopAll()`：停止並銷毀單一或全部過場。**不會**廣播 OnSequenceFinished。
- `IsPlaying(Handle)`、`GetSequencePlayer(Handle)`：查詢狀態或取得 `ULevelSequencePlayer`。
- `OnSequenceFinished(Handle)`：過場播完（含被跳過、bPauseAtEnd 停在最後一格）時廣播；手動 Stop 不廣播。存下播放時的 Handle 並在事件中比對。只在意單一過場時，也可用 `GetSequencePlayer(Handle)` 直接綁 Player 的 On Finished，就不用比對。

## 注意
- 專案內播放過場一律走這個 Subsystem，不要混用其他播放管理器的 Handle。
- 過場輸入設定（`CinematicMappingContext`、`CinematicInputModeTag`、`CinematicMappingPriority`）的 ini 區段為 `DefaultGame.ini` 的 `[/Script/LevelSequencePlayback.LevelSequencePlaybackSubsystem]`；未設定時不會動到玩家輸入。
- 需要被替換的 Actor 綁定，請在 Sequencer 裡給 Binding 加 Tag，或用 Binding ID，不要依賴製作時關卡裡的預覽 Actor。
