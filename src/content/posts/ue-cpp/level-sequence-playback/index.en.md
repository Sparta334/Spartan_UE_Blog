---
title: "A Small LevelSequence Playback System: Handles, Binding Overrides and Skippable Cutscenes (with AI Skill)"
published: 2026-12-21
description: "One WorldSubsystem handles cutscene playback: it returns a Handle, plays at any origin, swaps Sequence bindings for runtime Actors before playback, lets the player skip cutscenes, and switches input while a cutscene runs. Packaged as a standalone plugin: drop it into Plugins and go."
tags: [UE5, C++, Sequencer, SystemDesign]
category: UE C++
draft: false
---

> One `UWorldSubsystem` (`ULevelSequencePlaybackSubsystem`) plays, stops and skips every LevelSequence cutscene in the game. It ships as a standalone plugin, `LevelSequencePlayback`, with no dependency on any in-house framework.
> This post only covers how to use each function. The full source is at the end.
> ⚠️ Everything here was implemented on **UE 5.8**. Other engine versions may behave differently.


---

## Overview

| Function / event | Purpose |
|---|---|
| `PlayLevelSequence` | Plays a cutscene and returns a Handle |
| `StopLevelSequence` | Stops and destroys the cutscene for a Handle |
| `StopAll` | Stops every cutscene |
| `SkipSkippableSequences` | Skips every playing cutscene marked as skippable |
| `IsPlaying` | Whether a Handle is playing |
| `GetSequencePlayer` | Gets the `ULevelSequencePlayer` for a Handle |
| `OnSequenceFinished` | Broadcast when a cutscene finishes (including when skipped) |

All nodes live under the **LevelSequencePlayback** category. Get the subsystem with `Get LevelSequencePlaybackSubsystem`, then call them.

![Node list](./bp_node_list.webp "Right-click search for LevelSequencePlayback: every function, the OnSequenceFinished bind nodes, and Get LevelSequencePlaybackSubsystem")

---

## Installation

1. Download [LevelSequencePlayback.zip](/downloads/LevelSequencePlayback.zip), unzip it and put the `LevelSequencePlayback` folder in your project's `Plugins/`.
2. Regenerate project files and build. The plugin enables EnhancedInput for you.
3. (Optional) To switch player input during cutscenes, add this to `Config/DefaultGame.ini`:

```ini
[/Script/LevelSequencePlayback.LevelSequencePlaybackSubsystem]
CinematicMappingContext=/Game/Input/IMC_Cutscene.IMC_Cutscene
CinematicInputModeTag=EnhancedInput.Modes.Cutscene
CinematicMappingPriority=20
```

| Setting | Meaning |
|---|---|
| `CinematicMappingContext` | IMC added during cutscenes (for example, one that only binds "skip") |
| `CinematicInputModeTag` | Input Mode Tag added to Enhanced Input during cutscenes. Character IMCs can use an Input Mode Query to switch off while it is set |
| `CinematicMappingPriority` | Priority of the IMC above |

With neither set, playing a cutscene never touches player input. The system only removes the IMC and Tag it added itself, so anything other systems added stays.

---

## PlayLevelSequence

Plays a cutscene and returns a **Handle** (`int32`) used for stopping and querying it later. Returns `0` on failure (null Sequence, invalid World).

![PlayLevelSequence node](./bp_play.webp "All parameters of the PlayLevelSequence node")

| Parameter | Meaning |
|---|---|
| `Sequence` | The LevelSequence to play (soft reference, loaded synchronously on play) |
| `OriginTransform` | The cutscene's origin. Every absolute Transform Track in the Sequence (Spawnables and Possessables) is played relative to it, so one cutscene can play anywhere |
| `PlaybackSettings` | The engine's playback settings (loop, play rate, `bPauseAtEnd`, …) |
| `TagOverrides` | Replace bindings by **Binding Tag** with an array of Actors |
| `BindingIDOverrides` | Replace bindings by **Binding ID** (the `Get Sequence Binding` node) with an Actor |
| `bCanSkip` | Whether `SkipSkippableSequences` may skip it |
| `SkipToEndTime` | When skipped, jump to this many seconds before the end and play out the rest; `0` = jump straight to the end |

**OriginTransform**: author the cutscene around the world origin in Sequencer, then pass the trigger's Transform (say, where the boss stands) at runtime and the whole cutscene plays there.

![OriginTransform example](./bp_play_origin.webp "The triggering Actor's Transform wired into OriginTransform, so the cutscene plays there")

**`bPauseAtEnd`**: when checked, the cutscene holds on its last frame instead of being destroyed. `OnSequenceFinished` still fires, and you call `StopLevelSequence` yourself afterwards. Handy when the cutscene camera has to finish blending back to gameplay first.

### Binding overrides: TagOverrides and BindingIDOverrides

A Sequence asset is bound to preview Actors from the level it was authored in. At runtime you want the real characters. Both overrides are applied **before playback starts** and drop the asset's own bindings. An empty Actor means "bind to nothing", so that binding's tracks do nothing.

| Method | Best for |
|---|---|
| `TagOverrides` | Add a Tag to the binding in Sequencer (right-click → Tags). Callers only need the tag name. One tag can bind several Actors |
| `BindingIDOverrides` | Pick a binding straight from the Sequence with the `Get Sequence Binding` node, no tag needed |

For `TagOverrides`, first add a Tag to the binding in Sequencer:

![Binding Tag setup](./sequencer_binding_tag.webp "Right-click a binding in Sequencer → Tags and add the tag Camera")

Then, when playing, use `Make LevelSequenceTagOverride` to give the Tag and the Actors to bind:

![TagOverrides example](./bp_tag_override.webp "BindingTag set to Camera; Actors holds the Actors to bind (left empty here = bind to nothing)")

For `BindingIDOverrides`, pick the binding directly with `Get Sequence Binding`:

![BindingIDOverrides example](./bp_binding_id_override.webp "Get Sequence Binding picks SK_amalia from the Sequence and swaps in the player character")

---

## SkipSkippableSequences

Skips every playing cutscene with `bCanSkip = true` and returns how many it skipped.

- The cutscene jumps to the end (or `SkipToEndTime` seconds before it) and plays out, so **`OnSequenceFinished` fires as usual**. Whatever follows the cutscene does not need separate "watched" and "skipped" paths.
- Event Tracks inside the skipped range do not fire.
- Cutscenes already inside the `SkipToEndTime` range are left alone, so mashing the skip key is harmless.

What `SkipToEndTime` is for: the last second or so of a cutscene is usually the camera blending back to gameplay. Set it to something like `1.0` and a skip keeps that tail instead of hard-cutting.

![Skipping cutscenes](./bp_skip.webp "Call SkipSkippableSequences on the subsystem, usually from the cutscene IMC's "skip" Input Action")

---

## StopLevelSequence / StopAll

| Function | Meaning |
|---|---|
| `StopLevelSequence(Handle)` | Stops and destroys that cutscene; returns whether the Handle existed. Does **not** broadcast `OnSequenceFinished` |
| `StopAll()` | Stops every cutscene and restores cutscene input |

The subsystem calls `StopAll` on its own when the World ends or the level changes.

![Stopping cutscenes](./bp_stop.webp "StopLevelSequence takes a Handle; StopAll takes nothing")

---

## IsPlaying / GetSequencePlayer

| Function | Meaning |
|---|---|
| `IsPlaying(Handle)` | Whether that Handle's cutscene is playing |
| `GetSequencePlayer(Handle)` | Gets the engine's `ULevelSequencePlayer` to pause, change play rate or read the current time. Returns None for an invalid Handle |

![Querying a Handle](./bp_query.webp "Use the Handle returned by PlayLevelSequence to call IsPlaying, get the Sequence Player, or stop it")

---

## OnSequenceFinished

Broadcast when a cutscene finishes, with its Handle. Compare the Handle to tell whether it is the one you played.

| Case | Broadcast? |
|---|---|
| Plays to the end | ✅ (then destroyed automatically) |
| Skipped by `SkipSkippableSequences` | ✅ |
| `bPauseAtEnd` holding the last frame | ✅ (not destroyed, Stop it yourself) |
| `StopLevelSequence` / `StopAll` | ❌ |

If you only care about one cutscene, you can also take its Player with `GetSequencePlayer` and bind its `On Finished` directly, so the event doesn't need to compare Handles:

![Binding the finished event](./bp_on_finished.webp "GetSequencePlayer returns this cutscene's Player; bind its On Finished directly")

---

## Skill for AI tools

If you build with an AI tool that supports Agent Skills, such as Claude Code, drop this `SKILL.md` into the tool's skills folder (for example `.claude/skills/ue-level-sequence-playback/SKILL.md`). When you then ask the AI to play, skip or rebind cutscenes in a UE project, it uses this plugin instead of writing its own. The skill itself is written in Traditional Chinese.

> 📦 Download: [SKILL.md](/downloads/ue-level-sequence-playback/SKILL.md)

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

## Full source

> 📦 Download the plugin source: [LevelSequencePlayback.zip](/downloads/LevelSequencePlayback.zip)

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
