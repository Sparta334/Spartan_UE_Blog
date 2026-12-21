---
title: "LevelSequence 播放小系統：Handle 管理、綁定覆寫與可跳過過場（附 AI Skill）"
published: 2026-12-21
description: "一個 WorldSubsystem 包辦過場播放：回傳 Handle、指定播放原點、播放前把 Sequence 綁定換成執行期的 Actor、玩家按鍵跳過過場，以及過場期間自動切換輸入。整理成獨立插件，丟進 Plugins 就能用。"
tags: [UE5, C++, Sequencer, SystemDesign]
category: UE C++
draft: false
---

> 一個 `UWorldSubsystem`（`ULevelSequencePlaybackSubsystem`）負責遊戲中所有 LevelSequence 過場的播放、停止與跳過。整理成獨立插件 `LevelSequencePlayback`，不依賴其他自家框架。
> 本文只介紹各函式怎麼用；完整程式碼附在文末。
> ⚠️ 以下內容是在 **UE 5.8** 上實作的，其他版本的引擎行為可能有改變。


---

## 功能一覽

| 函式 / 事件 | 用途 |
|---|---|
| `PlayLevelSequence` | 播放過場，回傳 Handle |
| `StopLevelSequence` | 停止並銷毀指定 Handle 的過場 |
| `StopAll` | 停止所有過場 |
| `SkipSkippableSequences` | 跳過所有標記為可跳過、正在播放的過場 |
| `IsPlaying` | 查詢 Handle 是否正在播放 |
| `GetSequencePlayer` | 取得 Handle 對應的 `ULevelSequencePlayer` |
| `OnSequenceFinished` | 過場播完（含被跳過）時廣播 |

所有節點都在藍圖的 **LevelSequencePlayback** 分類下，先用 `Get LevelSequencePlaybackSubsystem` 取得 Subsystem 再呼叫。

![節點清單](./bp_node_list.webp "藍圖右鍵搜尋 LevelSequencePlayback：所有函式與 OnSequenceFinished 的綁定節點，以及 Get LevelSequencePlaybackSubsystem")

---

## 安裝

1. 下載 [LevelSequencePlayback.zip](/downloads/LevelSequencePlayback.zip)，解壓縮後把 `LevelSequencePlayback` 資料夾放到專案的 `Plugins/` 底下。
2. 重新產生專案檔並編譯。插件會自動啟用 EnhancedInput。
3. （選用）要在過場期間切換玩家輸入，在 `Config/DefaultGame.ini` 加上：

```ini
[/Script/LevelSequencePlayback.LevelSequencePlaybackSubsystem]
CinematicMappingContext=/Game/Input/IMC_Cutscene.IMC_Cutscene
CinematicInputModeTag=EnhancedInput.Modes.Cutscene
CinematicMappingPriority=20
```

| 設定 | 說明 |
|---|---|
| `CinematicMappingContext` | 過場期間加上的 IMC（例如只綁「跳過」鍵） |
| `CinematicInputModeTag` | 過場期間加到 Enhanced Input 的 Input Mode Tag，角色的 IMC 可以用 Input Mode Query 在過場時停用 |
| `CinematicMappingPriority` | 上面那個 IMC 的優先度 |

兩個都沒設定時，播放過場不會動到玩家輸入。只會移除系統自己加上的 IMC 與 Tag，其他系統原本加的不受影響。

---

## PlayLevelSequence

播放一段過場並回傳 **Handle**（`int32`），之後停止、查詢都用這個 Handle。失敗（Sequence 為空、World 無效）回傳 `0`。

![PlayLevelSequence 節點](./bp_play.webp "PlayLevelSequence 節點的所有參數")

| 參數 | 說明 |
|---|---|
| `Sequence` | 要播放的 LevelSequence（Soft Reference，播放時同步載入） |
| `OriginTransform` | 過場的原點。Sequence 裡所有絕對座標的 Transform Track（Spawnable 與 Possessable）都會以這個 Transform 為基準，同一段過場可以在不同位置播放 |
| `PlaybackSettings` | 原生的播放設定（迴圈、播放速率、`bPauseAtEnd` 等） |
| `TagOverrides` | 依 **Binding Tag** 把綁定換成指定的 Actor 陣列 |
| `BindingIDOverrides` | 依 **Binding ID**（`Get Sequence Binding` 節點）把綁定換成指定的 Actor |
| `bCanSkip` | 是否允許被 `SkipSkippableSequences` 跳過 |
| `SkipToEndTime` | 跳過時跳到「結尾前幾秒」繼續播完；`0` = 直接跳到結尾 |

**OriginTransform**：在 Sequencer 裡以世界原點製作過場，執行時傳入觸發點（例如 Boss 所在位置）的 Transform，整段過場就會搬到那裡播放。

![OriginTransform 範例](./bp_play_origin.webp "把觸發 Actor 的 Transform 接到 OriginTransform，過場就在這個位置播放")

**`bPauseAtEnd`**：勾選後播完會停在最後一格、不會自動銷毀，`OnSequenceFinished` 仍會廣播，之後要自己呼叫 `StopLevelSequence`。適合「過場鏡頭要等 Blend 回遊戲鏡頭後才結束」的情況。

### 綁定覆寫：TagOverrides 與 BindingIDOverrides

Sequence 資產裡綁的是製作時關卡中的預覽 Actor，執行期要換成真正的角色。兩種覆寫都在**開始播放前**套用，而且不保留資產原本的綁定；Actor 留空 = 綁成空的，該綁定的 Track 不作用。

| 方式 | 適合 |
|---|---|
| `TagOverrides` | 在 Sequencer 的 Binding 上加 Tag（右鍵 → Tags），呼叫端只要知道 Tag 名稱。一個 Tag 可以綁多個 Actor |
| `BindingIDOverrides` | 在藍圖用 `Get Sequence Binding` 節點直接選 Sequence 裡的某個綁定，不用另外加 Tag |

使用 `TagOverrides` 時，先在 Sequencer 裡替 Binding 加上 Tag：

![Binding Tag 設定](./sequencer_binding_tag.webp "在 Sequencer 的 Binding 上按右鍵 → Tags，加上 Camera 這個 Tag")

播放時用 `Make LevelSequenceTagOverride` 指定 Tag 與要綁定的 Actor：

![TagOverrides 範例](./bp_tag_override.webp "BindingTag 填 Camera，Actors 放要綁定的 Actor（這裡留空 = 綁成空的）")

使用 `BindingIDOverrides` 時，用 `Get Sequence Binding` 直接選綁定：

![BindingIDOverrides 範例](./bp_binding_id_override.webp "用 Get Sequence Binding 選 Sequence 裡的 SK_amalia，換成玩家角色")

---

## SkipSkippableSequences

跳過所有 `bCanSkip = true` 且正在播放的過場，回傳實際跳過的數量。

- 過場會跳到結尾（或結尾前 `SkipToEndTime` 秒）後繼續播完，**`OnSequenceFinished` 照常廣播**，播完後的流程不用分「看完」和「跳過」兩條路。
- 被跳過區間內的 Event Track 不會觸發。
- 已經在 `SkipToEndTime` 範圍內的過場不處理，連按跳過鍵不會出問題。

`SkipToEndTime` 的用途：過場最後幾秒通常是鏡頭 Blend 回遊戲，設成 `1.0` 之類的值，跳過時就保留這段收尾，不會硬切。

![跳過過場](./bp_skip.webp "從 Subsystem 呼叫 SkipSkippableSequences，通常接在過場 IMC 的「跳過」Input Action 上")

---

## StopLevelSequence / StopAll

| 函式 | 說明 |
|---|---|
| `StopLevelSequence(Handle)` | 停止並銷毀該過場，回傳 Handle 是否存在。**不會**廣播 `OnSequenceFinished` |
| `StopAll()` | 停止所有過場並還原過場輸入 |

切換關卡、World 結束時，Subsystem 會自動 `StopAll`。

![停止過場](./bp_stop.webp "StopLevelSequence 傳入 Handle；StopAll 不用參數")

---

## IsPlaying / GetSequencePlayer

| 函式 | 說明 |
|---|---|
| `IsPlaying(Handle)` | Handle 對應的過場是否正在播放 |
| `GetSequencePlayer(Handle)` | 取得原生的 `ULevelSequencePlayer`，需要暫停、改播放速率或讀目前時間時使用。Handle 無效回傳 None |

![查詢 Handle](./bp_query.webp "用 PlayLevelSequence 回傳的 Handle 查詢 IsPlaying、取得 Sequence Player 或停止")

---

## OnSequenceFinished

過場播完時廣播，參數是 Handle。用 Handle 判斷是不是自己播的那一段。

| 情況 | 是否廣播 |
|---|---|
| 正常播完 | ✅（之後自動銷毀） |
| 被 `SkipSkippableSequences` 跳過 | ✅ |
| `bPauseAtEnd` 停在最後一格 | ✅（不銷毀，需自己 Stop） |
| `StopLevelSequence` / `StopAll` | ❌ |

只關心某一段過場時，也可以用 `GetSequencePlayer` 取得那段的 Player，直接綁它的 `On Finished`，事件裡就不用比對 Handle：

![綁定播完事件](./bp_on_finished.webp "用 GetSequencePlayer 取得這段過場的 Player，直接綁它的 On Finished")

---

## 給 AI 工具用的 Skill

如果你用 Claude Code 之類支援 Agent Skills 的 AI 工具開發，可以把下面這份 `SKILL.md` 放進工具的 skills 資料夾（例如 `.claude/skills/ue-level-sequence-playback/SKILL.md`）。之後請 AI 在 UE 專案裡做過場播放、跳過過場、綁定覆寫時，它會直接使用這個插件，不會另外寫一套。

> 📦 下載：[SKILL.md](/downloads/ue-level-sequence-playback/SKILL.md)

````markdown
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
````

---

## 完整程式碼

> 📦 插件原始碼打包下載：[LevelSequencePlayback.zip](/downloads/LevelSequencePlayback.zip)

### LevelSequencePlayback.uplugin

```json
{
	"FileVersion": 3,
	"Version": 1,
	"VersionName": "1.0",
	"FriendlyName": "Level Sequence Playback",
	"Description": "World 範圍的 LevelSequence 播放小系統：Handle 管理、原點偏移、Binding 覆寫、可跳過過場、過場輸入模式。",
	"Category": "Gameplay",
	"CanContainContent": false,
	"Modules": [
		{
			"Name": "LevelSequencePlayback",
			"Type": "Runtime",
			"LoadingPhase": "Default"
		}
	],
	"Plugins": [
		{
			"Name": "EnhancedInput",
			"Enabled": true
		}
	]
}
```

### LevelSequencePlayback.Build.cs

```csharp
using UnrealBuildTool;

public class LevelSequencePlayback : ModuleRules
{
	public LevelSequencePlayback(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;

		PublicDependencyModuleNames.AddRange(new string[]
		{
			"Core",
			"CoreUObject",
			"Engine",
			"GameplayTags",
			"LevelSequence",
			"MovieScene",
		});

		PrivateDependencyModuleNames.AddRange(new string[]
		{
			"EnhancedInput",
		});
	}
}
```

### LevelSequencePlaybackSubsystem.h

```cpp
#pragma once

#include "CoreMinimal.h"
#include "GameplayTagContainer.h"
#include "MovieSceneObjectBindingID.h"
#include "MovieSceneSequencePlaybackSettings.h"
#include "Subsystems/WorldSubsystem.h"
#include "LevelSequencePlaybackSubsystem.generated.h"

class ALevelSequenceActor;
class ULevelSequence;
class ULevelSequencePlayer;
class ULevelSequencePlaybackProxy;
class UEnhancedInputLocalPlayerSubsystem;
class UInputMappingContext;

DECLARE_LOG_CATEGORY_EXTERN(LogLevelSequencePlayback, Log, All);

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FLevelSequencePlaybackFinished, int32, Handle);

/** 依 Binding Tag 把 Sequence 的綁定換成指定的 Actor。Actors 為空 = 綁成空的（該綁定的 Track 不作用） */
USTRUCT(BlueprintType)
struct FLevelSequenceTagOverride
{
	GENERATED_BODY()

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="LevelSequencePlayback")
	FName BindingTag;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="LevelSequencePlayback")
	TArray<TObjectPtr<AActor>> Actors;
};

/** 依 Binding ID（Get Sequence Binding 節點）把 Sequence 的綁定換成指定的 Actor。Actor 為空 = 綁成空的 */
USTRUCT(BlueprintType)
struct FLevelSequenceBindingIDOverride
{
	GENERATED_BODY()

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="LevelSequencePlayback")
	FMovieSceneObjectBindingID Binding;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="LevelSequencePlayback")
	TObjectPtr<AActor> Actor;
};

/** 僅記錄本次過場新增的輸入狀態，結束時不移除其他系統原有的設定。 */
USTRUCT()
struct FLevelSequenceInputState
{
	GENERATED_BODY()

	UPROPERTY()
	TWeakObjectPtr<UEnhancedInputLocalPlayerSubsystem> Subsystem;

	UPROPERTY()
	TObjectPtr<UInputMappingContext> MappingContext;

	bool bAddedMappingContext = false;
	bool bAddedInputModeTag = false;
};

USTRUCT()
struct FActiveLevelSequence
{
	GENERATED_BODY()

	UPROPERTY()
	TWeakObjectPtr<ULevelSequencePlayer> Player;

	UPROPERTY()
	TWeakObjectPtr<ALevelSequenceActor> Actor;

	UPROPERTY()
	TObjectPtr<ULevelSequencePlaybackProxy> Proxy;

	bool bPauseAtEnd = false;
	bool bInputActive = false;

	/** 可被 SkipSkippableSequences 跳過 */
	bool bCanSkip = false;

	/** 跳過時保留結尾前幾秒繼續播完；0 = 直接跳到結尾 */
	float SkipToEndTime = 0.f;
};

/**
 * 在 World 範圍內播放 ULevelSequence 的單一入口。
 * - OriginTransform 透過 ALevelSequenceActor 的 Instance Data（TransformOrigin）套用到所有絕對座標的 Transform Track
 *   （Spawnable 與 Possessable 都會；有 Attach Parent 的元件除外）。
 * - TagOverrides / BindingIDOverrides 在播放前綁定執行期的 Actor（不使用 Sequence 資產內原本的綁定）。
 * - PlaybackSettings.bPauseAtEnd 時播完不會自動銷毀，要由呼叫端 StopLevelSequence。
 * - bCanSkip 的過場可由 SkipSkippableSequences 一次跳過。
 * - 過場期間可自動套用 IMC 與 Input Mode Tag（於 DefaultGame.ini 設定，見下方 Config 屬性）。
 */
UCLASS(Config=Game)
class LEVELSEQUENCEPLAYBACK_API ULevelSequencePlaybackSubsystem : public UWorldSubsystem
{
	GENERATED_BODY()

	friend class ULevelSequencePlaybackProxy;

public:
	/**
	 * 播放 Sequence 並回傳 Handle（失敗回傳 0）。
	 * SkipToEndTime：跳過時跳到結尾前幾秒再繼續播完；0 = 直接跳到結尾。
	 */
	UFUNCTION(BlueprintCallable, meta=(DefaultToSelf=WorldContextObject, AutoCreateRefTerm="TagOverrides,BindingIDOverrides"), Category="LevelSequencePlayback")
	int32 PlayLevelSequence(UObject* WorldContextObject, TSoftObjectPtr<ULevelSequence> Sequence,
	                        const FTransform& OriginTransform,
	                        FMovieSceneSequencePlaybackSettings PlaybackSettings,
	                        const TArray<FLevelSequenceTagOverride>& TagOverrides,
	                        const TArray<FLevelSequenceBindingIDOverride>& BindingIDOverrides,
	                        bool bCanSkip = false,
	                        float SkipToEndTime = 0.f);

	/** 停止並銷毀指定過場。不會廣播 OnSequenceFinished。 */
	UFUNCTION(BlueprintCallable, Category="LevelSequencePlayback")
	bool StopLevelSequence(int32 Handle);

	/** 停止所有過場並還原過場輸入。 */
	UFUNCTION(BlueprintCallable, Category="LevelSequencePlayback")
	void StopAll();

	/**
	 * 跳過所有可跳過且正在播放的過場：跳到結尾並走正常播完流程，OnSequenceFinished 照常廣播。
	 * 被跳過區間內的 Event Track 不會觸發；已在 SkipToEndTime 範圍內的過場不處理。回傳跳過的數量。
	 */
	UFUNCTION(BlueprintCallable, Category="LevelSequencePlayback")
	int32 SkipSkippableSequences();

	UFUNCTION(BlueprintPure, Category="LevelSequencePlayback")
	bool IsPlaying(int32 Handle) const;

	UFUNCTION(BlueprintPure, Category="LevelSequencePlayback")
	ULevelSequencePlayer* GetSequencePlayer(int32 Handle) const;

	/** 過場播完（含被跳過）時廣播；bPauseAtEnd 的過場在停於最後一格時廣播。手動 Stop 不廣播。 */
	UPROPERTY(BlueprintAssignable, Category="LevelSequencePlayback")
	FLevelSequencePlaybackFinished OnSequenceFinished;

	virtual void Deinitialize() override;

private:
	/** 過場期間啟用的 IMC；未設定時不更動輸入。 */
	UPROPERTY(Config)
	TSoftObjectPtr<UInputMappingContext> CinematicMappingContext;

	/** 過場期間加入 Input Mode 的 Tag，供角色與過場 IMC 的 Input Mode Query 判斷。 */
	UPROPERTY(Config)
	FGameplayTag CinematicInputModeTag;

	UPROPERTY(Config)
	int32 CinematicMappingPriority = 20;

	UPROPERTY(Transient)
	TArray<FLevelSequenceInputState> CinematicInputStates;

	UPROPERTY()
	TMap<int32, FActiveLevelSequence> ActiveSequences;

	int32 NextHandle = 1;

	void HandlePlayerFinished(int32 Handle);
	void ReleaseSequenceInput(int32 Handle);
	void AcquireSequenceInput();
	void RestoreSequenceInput();
};

/** 把 Player / Actor 的無參數事件轉成帶 Handle 的呼叫（內部使用） */
UCLASS()
class ULevelSequencePlaybackProxy : public UObject
{
	GENERATED_BODY()

public:
	UPROPERTY()
	int32 Handle = 0;

	UPROPERTY()
	TWeakObjectPtr<ULevelSequencePlaybackSubsystem> Owner;

	UFUNCTION()
	void HandleFinished();

	UFUNCTION()
	void HandleStopped();

	UFUNCTION()
	void HandleActorDestroyed(AActor* DestroyedActor);
};
```

### LevelSequencePlaybackSubsystem.cpp

```cpp
#include "LevelSequencePlaybackSubsystem.h"

#include "DefaultLevelSequenceInstanceData.h"
#include "Engine/Engine.h"
#include "Engine/GameInstance.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "EnhancedInputSubsystems.h"
#include "InputMappingContext.h"
#include "LevelSequence.h"
#include "LevelSequenceActor.h"
#include "LevelSequencePlayer.h"

DEFINE_LOG_CATEGORY(LogLevelSequencePlayback);

int32 ULevelSequencePlaybackSubsystem::PlayLevelSequence(UObject* WorldContextObject,
                                                         TSoftObjectPtr<ULevelSequence> Sequence,
                                                         const FTransform& OriginTransform,
                                                         FMovieSceneSequencePlaybackSettings PlaybackSettings,
                                                         const TArray<FLevelSequenceTagOverride>& TagOverrides,
                                                         const TArray<FLevelSequenceBindingIDOverride>& BindingIDOverrides,
                                                         bool bCanSkip,
                                                         float SkipToEndTime)
{
	UWorld* World = GEngine ? GEngine->GetWorldFromContextObject(WorldContextObject, EGetWorldErrorMode::LogAndReturnNull) : nullptr;
	if (World == nullptr)
	{
		UE_LOG(LogLevelSequencePlayback, Warning, TEXT("PlayLevelSequence: invalid WorldContextObject."));
		return 0;
	}

	ULevelSequence* LoadedSequence = Sequence.LoadSynchronous();
	if (LoadedSequence == nullptr)
	{
		UE_LOG(LogLevelSequencePlayback, Warning, TEXT("PlayLevelSequence: Sequence is null or failed to load."));
		return 0;
	}

	ALevelSequenceActor* OutActor = nullptr;
	ULevelSequencePlayer* Player = ULevelSequencePlayer::CreateLevelSequencePlayer(World, LoadedSequence, PlaybackSettings, OutActor);
	if (Player == nullptr || OutActor == nullptr)
	{
		UE_LOG(LogLevelSequencePlayback, Warning, TEXT("PlayLevelSequence: CreateLevelSequencePlayer returned null."));
		return 0;
	}

	OutActor->SetActorTransform(OriginTransform, /*bSweep*/ false, nullptr, ETeleportType::ResetPhysics);
	// 只移動 Actor 不會影響 Spawnable，要透過 Instance Data 的 TransformOrigin 才會套用原點
	if (UDefaultLevelSequenceInstanceData* InstanceData = Cast<UDefaultLevelSequenceInstanceData>(OutActor->DefaultInstanceData))
	{
		OutActor->bOverrideInstanceData = true;
		InstanceData->TransformOriginActor = nullptr;
		InstanceData->TransformOrigin = OriginTransform;
	}
	else
	{
		UE_LOG(LogLevelSequencePlayback, Warning, TEXT("PlayLevelSequence: %s has no DefaultLevelSequenceInstanceData, OriginTransform is ignored."), *GetNameSafe(OutActor));
	}

	// 綁定覆寫一律在 Play 前套用，第 0 幀（含 Event Track）就使用新綁定。
	// 不使用資產內原本的綁定，避免綁到製作時關卡裡的預覽 Actor。
	for (const FLevelSequenceTagOverride& Override : TagOverrides)
	{
		TArray<AActor*> Actors;
		for (AActor* Actor : Override.Actors)
		{
			if (Actor)
			{
				Actors.Add(Actor);
			}
		}
		OutActor->SetBindingByTag(Override.BindingTag, Actors, /*bAllowBindingsFromAsset*/ false);
	}
	for (const FLevelSequenceBindingIDOverride& Override : BindingIDOverrides)
	{
		TArray<AActor*> Actors;
		if (Override.Actor)
		{
			Actors.Add(Override.Actor);
		}
		OutActor->SetBinding(Override.Binding, Actors, /*bAllowBindingsFromAsset*/ false);
	}

	const int32 Handle = NextHandle++;

	ULevelSequencePlaybackProxy* Proxy = NewObject<ULevelSequencePlaybackProxy>(this);
	Proxy->Handle = Handle;
	Proxy->Owner = this;
	Player->OnFinished.AddDynamic(Proxy, &ULevelSequencePlaybackProxy::HandleFinished);
	Player->OnStop.AddDynamic(Proxy, &ULevelSequencePlaybackProxy::HandleStopped);
	OutActor->OnDestroyed.AddDynamic(Proxy, &ULevelSequencePlaybackProxy::HandleActorDestroyed);

	FActiveLevelSequence Entry;
	Entry.Player = Player;
	Entry.Actor = OutActor;
	Entry.Proxy = Proxy;
	Entry.bPauseAtEnd = PlaybackSettings.bPauseAtEnd;
	Entry.bInputActive = true;
	Entry.bCanSkip = bCanSkip;
	Entry.SkipToEndTime = FMath::Max(SkipToEndTime, 0.f);
	ActiveSequences.Add(Handle, Entry);

	AcquireSequenceInput();
	Player->Play();
	return Handle;
}

bool ULevelSequencePlaybackSubsystem::StopLevelSequence(int32 Handle)
{
	FActiveLevelSequence* Entry = ActiveSequences.Find(Handle);
	if (Entry == nullptr)
	{
		return false;
	}

	// 先移出表格，避免 Stop／Destroy 的事件重新進入時重複清理。
	ReleaseSequenceInput(Handle);
	const FActiveLevelSequence StoppedEntry = *Entry;
	ActiveSequences.Remove(Handle);
	if (StoppedEntry.Player.IsValid())
	{
		StoppedEntry.Player->OnFinished.RemoveDynamic(StoppedEntry.Proxy.Get(), &ULevelSequencePlaybackProxy::HandleFinished);
		StoppedEntry.Player->OnStop.RemoveDynamic(StoppedEntry.Proxy.Get(), &ULevelSequencePlaybackProxy::HandleStopped);
		StoppedEntry.Player->Stop();
	}
	if (StoppedEntry.Actor.IsValid())
	{
		StoppedEntry.Actor->OnDestroyed.RemoveDynamic(StoppedEntry.Proxy.Get(), &ULevelSequencePlaybackProxy::HandleActorDestroyed);
		StoppedEntry.Actor->Destroy();
	}
	return true;
}

void ULevelSequencePlaybackSubsystem::StopAll()
{
	TArray<int32> Handles;
	ActiveSequences.GetKeys(Handles);
	for (int32 Handle : Handles)
	{
		StopLevelSequence(Handle);
	}
	RestoreSequenceInput();
}

int32 ULevelSequencePlaybackSubsystem::SkipSkippableSequences()
{
	int32 SkippedCount = 0;
	for (const TPair<int32, FActiveLevelSequence>& Pair : ActiveSequences)
	{
		const FActiveLevelSequence& Entry = Pair.Value;
		ULevelSequencePlayer* Player = Entry.Player.Get();
		if (!Entry.bCanSkip || !Player || !Player->IsPlaying())
		{
			continue;
		}

		// 跳到結尾前並維持播放，讓之後走正常播完流程（GoToEndAndStop 不保證觸發 OnFinished）
		// SkipToEndTime 為 0 時停在結尾前半格，下一幀就播完
		const FQualifiedFrameTime EndTime = Player->GetEndTime();
		const FFrameTime KeepTime = Entry.SkipToEndTime > 0.f ? EndTime.Rate.AsFrameTime(Entry.SkipToEndTime) : FFrameTime(FFrameNumber(0), 0.5f);
		const FFrameTime Target = FMath::Max(EndTime.Time - KeepTime, Player->GetStartTime().Time);
		if (Player->GetCurrentTime().Time >= Target)
		{
			continue;
		}
		Player->SetPlaybackPosition(FMovieSceneSequencePlaybackParams(Target, EUpdatePositionMethod::Jump));
		++SkippedCount;
	}
	return SkippedCount;
}

bool ULevelSequencePlaybackSubsystem::IsPlaying(int32 Handle) const
{
	const FActiveLevelSequence* Entry = ActiveSequences.Find(Handle);
	return Entry != nullptr && Entry->Player.IsValid() && Entry->Player->IsPlaying();
}

ULevelSequencePlayer* ULevelSequencePlaybackSubsystem::GetSequencePlayer(int32 Handle) const
{
	const FActiveLevelSequence* Entry = ActiveSequences.Find(Handle);
	return Entry != nullptr ? Entry->Player.Get() : nullptr;
}

void ULevelSequencePlaybackSubsystem::Deinitialize()
{
	StopAll();
	Super::Deinitialize();
}

void ULevelSequencePlaybackSubsystem::HandlePlayerFinished(int32 Handle)
{
	FActiveLevelSequence* Entry = ActiveSequences.Find(Handle);
	if (Entry == nullptr)
	{
		return;
	}

	ReleaseSequenceInput(Handle);

	// bPauseAtEnd：停在最後一格，保留到呼叫端 StopLevelSequence（例如要等鏡頭 blend 回遊戲鏡頭後才結束）
	if (Entry->bPauseAtEnd)
	{
		OnSequenceFinished.Broadcast(Handle);
		return;
	}

	StopLevelSequence(Handle);
	OnSequenceFinished.Broadcast(Handle);
}

void ULevelSequencePlaybackSubsystem::ReleaseSequenceInput(int32 Handle)
{
	if (FActiveLevelSequence* Entry = ActiveSequences.Find(Handle))
	{
		Entry->bInputActive = false;
	}
	for (const TPair<int32, FActiveLevelSequence>& Pair : ActiveSequences)
	{
		if (Pair.Value.bInputActive)
		{
			return;
		}
	}
	RestoreSequenceInput();
}

void ULevelSequencePlaybackSubsystem::AcquireSequenceInput()
{
	if (CinematicMappingContext.IsNull() || !CinematicInputModeTag.IsValid())
	{
		return;
	}

	UInputMappingContext* Context = CinematicMappingContext.LoadSynchronous();
	UGameInstance* GameInstance = GetWorld()->GetGameInstance();
	if (!Context || !GameInstance)
	{
		return;
	}

	FGameplayTagContainer Tags(CinematicInputModeTag);
	for (ULocalPlayer* LocalPlayer : GameInstance->GetLocalPlayers())
	{
		UEnhancedInputLocalPlayerSubsystem* Input = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(LocalPlayer);
		if (!Input || CinematicInputStates.ContainsByPredicate([Input](const FLevelSequenceInputState& State)
		{
			return State.Subsystem.Get() == Input;
		}))
		{
			continue;
		}

		FLevelSequenceInputState State;
		State.Subsystem = Input;
		State.MappingContext = Context;
		State.bAddedMappingContext = !Input->HasMappingContext(Context);
		State.bAddedInputModeTag = !Input->GetInputMode().HasTagExact(CinematicInputModeTag);
		CinematicInputStates.Add(State);

		// 立即重建，避免播放第一幀仍收到角色輸入；按住的按鍵須放開後才重新生效。
		FModifyContextOptions Options;
		Options.bForceImmediately = true;
		if (State.bAddedMappingContext)
		{
			Input->AddMappingContext(Context, CinematicMappingPriority, Options);
		}
		if (State.bAddedInputModeTag)
		{
			Input->AppendTagsToInputMode(Tags, Options);
		}
	}
}

void ULevelSequencePlaybackSubsystem::RestoreSequenceInput()
{
	FGameplayTagContainer Tags(CinematicInputModeTag);
	FModifyContextOptions Options;
	Options.bForceImmediately = true;
	for (const FLevelSequenceInputState& State : CinematicInputStates)
	{
		if (UEnhancedInputLocalPlayerSubsystem* Input = State.Subsystem.Get())
		{
			if (State.bAddedMappingContext)
			{
				Input->RemoveMappingContext(State.MappingContext, Options);
			}
			if (State.bAddedInputModeTag)
			{
				Input->RemoveTagsFromInputMode(Tags, Options);
			}
		}
	}
	CinematicInputStates.Empty();
}

void ULevelSequencePlaybackProxy::HandleFinished()
{
	if (Owner.IsValid())
	{
		Owner->HandlePlayerFinished(Handle);
	}
}

void ULevelSequencePlaybackProxy::HandleStopped()
{
	if (Owner.IsValid())
	{
		Owner->ReleaseSequenceInput(Handle);
	}
}

void ULevelSequencePlaybackProxy::HandleActorDestroyed(AActor* DestroyedActor)
{
	if (Owner.IsValid())
	{
		Owner->StopLevelSequence(Handle);
	}
}
```

### LevelSequencePlaybackModule.cpp

```cpp
#include "Modules/ModuleManager.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, LevelSequencePlayback)
```
