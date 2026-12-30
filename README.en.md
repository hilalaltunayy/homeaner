<div align="center">

<img src="docs/readme/hero.en.svg" alt="Homeaner: Vız the bee flying past a honey jar" width="100%">

[Türkçe](README.md) · **English**

A family app for sharing chores: do the task, show it with a photo, earn **honey**.<br>
iOS, Android and web · Turkish, English, German

![Expo SDK 58](https://img.shields.io/badge/Expo_SDK_58-2A2430?style=for-the-badge&logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React_Native-FFC531?style=for-the-badge&logo=react&logoColor=2A2430)
![TypeScript](https://img.shields.io/badge/TypeScript-2A2430?style=for-the-badge&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1F9E73?style=for-the-badge&logo=supabase&logoColor=white)
![Claude](https://img.shields.io/badge/Vız_·_Claude-E8603F?style=for-the-badge&logo=anthropic&logoColor=white)

<br>

<img src="docs/readme/flow.en.svg" alt="How it works: assign, snap, approve, earn honey" width="92%">

</div>

<br>

## See it in action

<table>
<tr>
<td align="center" width="25%"><img src="docs/readme/onay.webp" alt="Approving a task by swiping its card" width="100%"><br><b>Swipe to approve</b><br><sub>Proof comes in, a parent decides</sub></td>
<td align="center" width="25%"><img src="docs/readme/kavanoz.webp" alt="Honey jars, reward shop and history" width="100%"><br><b>Honey jar</b><br><sub>Goals, rewards, badges</sub></td>
<td align="center" width="25%"><img src="docs/readme/hayal.webp" alt="Adding honey to a shared family dream" width="100%"><br><b>Family Dream</b><br><sub>Everyone chips in</sub></td>
<td align="center" width="25%"><img src="docs/readme/yilbasi.webp" alt="New Year theme with snow, garland and a tree that shakes when tapped" width="100%"><br><b>Seasonal theme</b><br><sub>Snow falls, tap the tree to shake it</sub></td>
</tr>
</table>

## What's in the hive

| | |
|---|---|
| 🍯 **Honey jar** | Approved tasks earn honey for rewards, savings goals or a shared family dream. Honey is a point, not money. |
| 🐝 **Vız** | An AI bee that writes parents a note on proof photos and answers "who did what on 20 November?" from the records. Parents always decide. |
| ⚖️ **Fair Share Report** | Invisible work such as appointments and planning counts too. |
| 🏡 **Home Health** | Reminders for the boiler, filters and smoke alarm batteries before they are due. |
| 🌱 **Skill Path and Kindness Hive** | Keeps track of the skills children learn and the family's good deeds. |
| 🤝 **Friend hives** | Optional shared goals and a weekly league under an alias. Children's names and photos are never shown to other families. |

## Built with children in mind

- Only a parent creates a child profile; a child's device connects with a 6-digit code, no email needed.
- Leaving child mode needs the parent PIN.
- Children are never ranked against each other, and there are no ads.
- Proof photos are deleted automatically 7 days after the decision.

## How it works

```mermaid
flowchart LR
  A["📱 App<br/>Expo · React Native"] -->|row-level security| B[("🐘 Supabase<br/>Postgres · Frankfurt")]
  A -->|proof photo, chat| C["🐝 Vız gateway<br/>quota and cost control"]
  C --> D["Claude Haiku"]
  C --> B
  E["💳 RevenueCat"] -->|subscription events| B
  B -->|scheduled jobs| F["🔔 Notifications"]
```

Honey entries live in an append-only ledger, database rules keep families apart, and the AI key stays on the server.

## Try it

```bash
npm install
npm run web
```

Without an `.env` file the app opens in **demo mode** with a sample family.

**Tests:** 100+ unit tests, 110 database tests on a real Postgres engine and 100+ end-to-end tests at phone and desktop sizes. Developer docs are in Turkish: [docs/gelistirme.md](docs/gelistirme.md).

<div align="center"><sub>Getting ready to launch 🐝 · © Hilal Yeşim Altunay</sub></div>
