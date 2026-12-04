<p align="center"><img src="installer/icon.png" width="120" alt="Trial of Twenty icon"></p>

<h1 align="center">Trial of Twenty</h1>
<p align="center"><b>The Oracle holds a secret. You have twenty questions to name it.</b><br>
A dark-fantasy guessing game for Windows and Linux.</p>

<p align="center">
  <a href="https://github.com/Samir-syazwan/trial-of-twenty/releases/latest"><b>⬇ Download for Windows</b></a> ·
  <a href="https://github.com/Samir-syazwan/trial-of-twenty/releases/latest"><b>⬇ Download for Linux</b></a>
</p>

---

## About the game

You step into a torch-lit arena where an all-seeing Oracle has chosen a secret: an animal, a food, a vehicle, an object or
something from nature. Before each trial, two champions duel in a short 3D fight that you steer with quick key presses.
Then you walk the Oracle's realm in 3D: seven spirit shrines stand around its altar, and each will answer three questions
before it goes dark. Answers come only as **yes**, **no**, **sometimes** or **unsure**, powered by an OpenAI model. Find
the hidden relic for a hint, then return to the altar to name the secret. Name it within twenty moves and you win the trial and climb the Champions board. Run out of moves and the Oracle
reveals what it was hiding.

| | |
|---|---|
| **Genre** | Word / deduction game |
| **Players** | 1 (accounts on your own computer, shared leaderboard per computer) |
| **Systems** | Windows 10 and 11 (64-bit), Linux 64-bit (Ubuntu 22.04+, Debian 12+) |
| **Size** | about 25 MB download, 55 MB installed |
| **Internet** | needed while you play (the Oracle runs on OpenAI) |
| **You need** | your own OpenAI API key (see [Cost](#what-it-costs)) |
| **Price** | free |

<p align="center"><img src="docs/login.jpg" width="420" alt="The login screen in the arena"></p>

## Rules

1. The Oracle picks one secret and tells you its category.
2. You have **20 moves**. A question uses one move. A wrong guess also uses one move.
3. The Oracle answers only *yes*, *no*, *sometimes* or *unsure*.
4. After **10 moves** a golden **relic** appears somewhere in the realm (it is marked on the map). Taking it gives **one hint** and
   uses one move.
5. Questions are asked at the **spirit shrines**. Each shrine answers **three** questions, then goes dark, so
   you must travel to others. The secret is named at the **Oracle's altar** in the centre.
6. Name the secret (for example "an elephant" or "elephants") to win. Plurals, "a", "an" and "the" do not matter.
7. If all 20 moves are used without the right answer, you lose and the secret is revealed.
8. Wins go on the **Champions** leaderboard. Your **Game ID** (like `TQ-7K2M9Q`) is yours for good and never changes; you may change
   your username.

## Install and play

**1. Download** the file for your system from the [Releases page](https://github.com/Samir-syazwan/trial-of-twenty/releases/latest):

| System | File |
|---|---|
| Windows 10 / 11 | `TrialOfTwenty-Setup-<version>.exe` |
| Linux | `TrialOfTwenty-<version>-x86_64.AppImage` |

**2. Run it.**

- **Windows:** double-click the file, then Next, Next, Install, Finish. The installer is not code-signed, so Windows may show
  *"Windows protected your PC"*. Click **More info**, then **Run anyway**.
- **Linux:** right-click the file, Properties, Permissions, tick **Allow executing file as program** (or run
  `chmod +x TrialOfTwenty-*.AppImage`), then double-click it. On Ubuntu 22.04 you may first need `sudo apt install libfuse2`.

**3. Open the game** from the Start menu or desktop icon (Windows), or by double-clicking the AppImage (Linux). A small
window opens and your browser shows the game. **Keep that window open while you play. Closing it stops the game.**

**4. First time only: the settings pop-up.** Paste your OpenAI API key
([where do I get a key?](https://platform.openai.com/api-keys)), press **Test key**, then **Save and play**.
Add an email address and an *app password* only if you want **Forgot password** to work; otherwise press **Skip email**.

<p align="center"><img src="docs/setup-popup.jpg" width="420" alt="The first-run settings pop-up"></p>

**5. Create an account and play.** Choose a username, email and password, win the duel, and start asking.

## Controls

| Where | Key | Does |
|---|---|---|
| Choosing a champion | <kbd>←</kbd> / <kbd>A</kbd>, <kbd>→</kbd> / <kbd>D</kbd>, <kbd>Enter</kbd> | pick the fire or ice champion |
| The duel | the key shown on screen, arrows, <kbd>Space</kbd> (tap, hold or mash) | win each round of the fight; on a phone, tap |
| After losing the duel | <kbd>R</kbd> fight again · <kbd>C</kbd> continue to the questions | |
| Skip the duel | <kbd>Esc</kbd> | |
| Walk | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> (W/S forward and back, A/D step sideways), <kbd>Shift</kbd> to run | on a phone, the on-screen arrows |
| Look around | <kbd>←</kbd> <kbd>→</kbd> or <kbd>Q</kbd> <kbd>E</kbd>, or drag with the mouse | |
| Talk | <kbd>X</kbd> near a shrine, the relic or the altar · <kbd>Z</kbd> or <kbd>Esc</kbd> to leave | |
| Other | <kbd>J</kbd> journal (every answer, by shrine) · <kbd>F</kbd> full screen | |
| Anywhere | ⚙ Settings · 🔊 sound on/off | |

## What it costs

The game is free, but the Oracle uses **your own OpenAI account**, and OpenAI charges that account for each answer. One full
game of 20 moves costs on average **about $0.0004 (four hundredths of a US cent)** with the default model, `gpt-6-luna`, so 1,000 games cost about $0.38
(see [submission/cost_report.md](submission/cost_report.md)). A cheaper model costs less; change it under ⚙ Settings, Advanced.
Your key is stored only on your computer and is sent only to OpenAI.

## Where your data lives

| | Windows | Linux |
|---|---|---|
| Settings (your key and email) | `%APPDATA%\TrialOfTwenty\settings.json` | `~/.config/trial-of-twenty/settings.json` |
| Accounts, games, leaderboard | `%APPDATA%\TrialOfTwenty\twenty.db` | `~/.config/trial-of-twenty/twenty.db` |

The settings file can only be read by your own user account. Installing a newer version keeps both files.

## Uninstall

- **Windows:** Settings, Apps, *Trial of Twenty*, Uninstall (or the Uninstall shortcut in the Start menu). It asks
  **"Also remove my data?"**. Answer *No* to keep your accounts for a later install.
- **Linux:** delete the AppImage. To remove your data too, delete `~/.config/trial-of-twenty`.

## Troubleshooting

| Problem | Fix |
|---|---|
| **The page does not open** | Look at the game window: it prints the address, for example `http://127.0.0.1:8401`. Open that in your browser. If the window closed at once, open the game again and read its message. |
| **"OpenAI rejected your key"** or **no credit left** | The settings pop-up opens by itself. Paste a working key (or add credit at platform.openai.com/settings/organization/billing) and press **Test key**. |
| **Port in use** | Nothing to do: the game picks the next free port and shows it in its window. |
| **I want to change my key or model** | ⚙ **Settings** (top right), paste the new key, **Test key**, **Save and play**. |
| **I forgot my password** | On the login page press **Lost your key?**, enter your account's email and press **Send the reset email**. Open the link in the email (or type its 6-digit code on the same page) and choose a new password. The link and code work once, for 15 minutes, and only while the game is running. This needs an email in Settings: without one the login page says *Password reset is off. Add an email in Settings*. |
| **Windows protected your PC** | Click **More info**, then **Run anyway**. |
| **Linux: the AppImage does nothing** | Install FUSE (`sudo apt install libfuse2`) or run it from a terminal to see the message. |

---

Developers: see [DEVELOPING.md](DEVELOPING.md) to run from source, run the tests and build the installers, and
[ARCHITECTURE.md](ARCHITECTURE.md) for how the page talks to the backend.

<p align="center">Made by <b>Samir Syazwan</b> · <a href="https://github.com/Samir-syazwan">@Samir-syazwan</a></p>
