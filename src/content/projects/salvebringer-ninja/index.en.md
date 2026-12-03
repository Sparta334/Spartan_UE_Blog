<!-- Image to add: key art (the Steam main capsule works well), e.g. ./capsule.webp -->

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
| Publisher | Mango Party |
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

- **Haruse:** a 20-year-old prodigy of ice ninjutsu, overprotected by the village chief, who has not yet passed the official ninja trial.
- **Oboro:** a 28-year-old jonin who is a master of social manipulation and is not shy about using her charm as a weapon.

## What I worked on

This is a company project, so this section describes my work only through what you can see in the game, not internal code or architecture.

### Enemy AI: crowds that surround the player

The fun of a light musou game is getting surrounded by a crowd and then smashing through it. I work on making the rank-and-file enemies move like a squad instead of a clump:

- **Spreading out to surround:** enemies fan out around the player to form an encirclement instead of piling onto one spot.
- **Pressure that stays fair:** enemies take turns stepping in to attack while the rest wait for an opening around the player, so the player always feels the pressure of the crowd and can still read who is about to strike.
- **Reacting to the fight:** when the player dashes away or knocks enemies flying, the encirclement re-forms so the fight keeps its rhythm.

<!-- Video to add: gameplay of the player surrounded by enemies taking turns to attack, e.g. ./crowd-surround.mp4 -->

### Combat feel

Beyond enemy behavior, I also help tune the overall combat feel so that slicing into a crowd feels satisfying and clear: the player's attacks land with impact, enemies react clearly when hit, and even with many enemies on screen the player can read the battlefield and make decisions.

<!-- Video to add: gameplay of a combo clearing a crowd, e.g. ./combat.mp4 -->

<!-- Images to add: game screenshots, e.g. ./screenshot-1.webp, ./screenshot-2.webp -->
