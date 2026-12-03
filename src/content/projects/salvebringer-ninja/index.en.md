<div align="center">

![Salvebringer Ninjas](./capsule.webp)

</div>

An outbreak spreads, civilization crumbles, and humanity's last hope rests with an order of mysterious ninjas who have hidden from the world for decades: the Salvebringer Ninjas. Salvebringer Ninjas is a Japanese-style, light musou action ARPG in the vein of the SENRAN KAGURA series, pairing the thrill of cutting through crowds of enemies with boss fights that demand real attention.

I work on this project at my company. It is developed by HyperLuckyRabbit and published by Mango Party.

:::tip
The Steam page is live. You can wishlist the game, and the Playtest includes a Tokyo Game Show (TGS) special stage. Release is planned for Q2 2027; check the publisher's announcements for the final date. [Visit the Steam page](https://store.steampowered.com/app/3953390/_/)
:::

<!-- Video to add: gameplay footage, e.g. ./gameplay.mp4 -->

## About the game

Haruse, a young kunoichi, sneaks out of her ninja village for the first time. What starts as a small training trip turns into a bizarre infection outbreak in a quiet town. Teaming up with the jonin Oboro, she fights through city districts, facilities and enemy strongholds against the Ghoul Corps. Tracking down whoever is behind the infection, the two uncover a larger conspiracy, one tied to a secret about Haruse herself.

| Item | Details |
| --- | --- |
| Genre | Action, adventure (third-person 3D hack and slash) |
| Developer | HyperLuckyRabbit |
| Publisher | Mango Party ([Steam](https://store.steampowered.com/developer/MangoParty) · [Instagram](https://www.instagram.com/mangoparty_games/) · [X](https://x.com/MangoParty_chan) · [Portaly](https://portaly.cc/mangoparty)) |
| Platform | Windows (Steam), full controller support |
| Languages | Traditional Chinese, Simplified Chinese, English, Japanese, Korean (full Japanese voice) |
| Planned release | Q2 2027 |

### Features

- **Fast-paced, exhilarating hack-and-slash combat:** crowds of enemies rush in, and one combo clears a whole group.
- **Powerful, uniquely designed bosses:** each boss has its own moves and rhythm to read and answer.
- **Progression:** buy gear and learn new techniques to grow into a stronger ninja.
- **Two kunoichi, two combat styles:** play as Haruse or Oboro, each with a distinct way to fight.

### Characters

<!-- Image to add: Haruse and Oboro character art, e.g. ./haruse.webp, ./oboro.webp -->

- **Haruse:** a 20-year-old prodigy of ice ninjutsu, overprotected by the village chief, who has not yet passed the official ninja trial.<br>
  A speed-type ninja, she wields swift wind ninjutsu for rapid, precise chains of slashes, and ice ninjutsu that controls enemies over a wide area.
- **Oboro:** a 28-year-old jonin who is a master of social manipulation and is not shy about using her charm as a weapon.<br>
  A power-type ninja, almost all of her moves can be greatly strengthened by charging, and she commands two opposing forces: fire and water ninjutsu.

## My role

This section lists only what I am responsible for, not internal code or architecture.

I am the assistant programmer on the project, mainly responsible for:

- **Enemy AI:** enemy behavior, such as crowds of enemies surrounding the player.
- **Enemy abilities:** building enemy skills with GAS (the Gameplay Ability System).
- **Combat tuning tools:** designing debug tools for tuning the combat experience, cutting the time spent replaying the game flow during repeated fine-tuning.
- **Enemy and player interaction:** designing attack snapping and lock-on, player turning, camera work for enemy special moves and similar interactions, plus the workflow and interfaces that level designers use to set them up.
- **Tutorials:** implementing the in-game guidance.
- **Post-launch maintenance:** quickly applying the tweaks and suggestions collected after playtests.

### Enemy AI

<div align="center">
<video src="./enemy-ai.mp4" controls playsinline preload="metadata" width="100%"></video>
<br><em>Gameplay: a crowd of enemies closing in on the player</em>
</div>

### Enemy and player interaction

<div align="center">
<video src="./interaction.mp4" controls playsinline preload="metadata" width="100%"></video>
<br><em>Gameplay: lock-on and special moves in the fight against the boss Tengu</em>
</div>

- **Lock-on:** the player can lock onto an enemy, the target is marked on screen, and the player can stay focused on the opponent in front of them.
- **Player turning:** the character turns toward the enemy when attacking, so attacks land on the target.
- **Camera work for enemy special moves:** when an enemy uses a special move, the camera follows the action so the player can read the move and react.
- **Workflow and interfaces for level designers:** these interactions are packaged into a set workflow and interfaces that level designers use directly to set them up in levels.

### Tutorials and guidance

<div align="center">
<video src="./guidance.mp4" controls playsinline preload="metadata" width="100%"></video>
<br><em>Gameplay: the objective marker and enemies on the minimap</em>
</div>

- **Objective marker:** an on-screen marker shows where the next objective is and how far away, guiding the player.
- **Enemies on the minimap:** enemy markers show on the minimap in real time, so the player is never unsure whether any enemies are left.

<!-- Images to add: game screenshots, e.g. ./screenshot-1.webp, ./screenshot-2.webp -->
