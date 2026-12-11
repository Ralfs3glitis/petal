# Petal 🌸

Cute, private birthday & name day reminders. An installable web app for iPhone, Android and computers.

- **Agenda** of everyone's next birthday and name day, nearest first
- **Latvian name days** found automatically from the first name (official + extended list, and 22 May for names in no list)
- **Age** ("turns 31"), **zodiac sign**, **gift ideas** that stay with the person year after year
- **Several reminders per date** ("1 week before · 09:00", "On the day · 09:00")
- **Export / import** as `.ics` (Google Calendar, Apple Calendar, Outlook) or `.csv`
- Works **offline** and opens instantly. No accounts, no tracking.

**Petal's address: https://Ralfs3glitis.github.io/petal/**

Your people are stored only on your own device. Nothing is ever uploaded.

## How reminders reach you

Web apps cannot schedule notifications by themselves, so Petal uses what each device allows:

| Device | Install | Reminders come from |
| --- | --- | --- |
| iPhone / iPad | Safari → *Add to Home Screen* | The **Calendar app**: Petal adds every birthday and name day as a yearly event with alerts. Works even when Petal is closed and the phone is offline. |
| Android | Chrome → *Install* | **Petal's own notifications**, checked in the background about twice a day. For exact times, also add Petal to Google Calendar. |
| Computer | Chrome / Edge → *Install* (optional) | Your **calendar** (Google, Outlook, Apple) via a calendar file, or desktop notifications while the browser runs. |

On every device, opening Petal shows a **🔔 Coming up** banner with reminders that are due.

## Language

Petal speaks **English** and **Latvian** (latviešu). It starts in your phone's language when it is one of these, otherwise in English. To switch: **⋯ → 🌐 Language → English / Latviešu**. Dates, reminder notifications and calendar files follow the language you pick.

This guide uses the English button names; in Latvian they read differently (for example *Reminders* is *Atgādinājumi*).

---

## iPhone and iPad

You need iOS 16.4 or newer.

### Install it

1. Open Petal's address in **Safari**.
2. Tap **Share** (the square with the arrow; on iOS 26 you may find it under the **⋯** button), then **Add to Home Screen**. On iOS 26, keep **Open as Web App** switched on. Tap **Add**.
3. Open Petal from the new **icon on your Home Screen**, not from Safari.
4. Add your people **in the app you opened from the icon**. The Home Screen app keeps its own data, separate from Safari: people added in a Safari tab don't appear in the app.

### Turn on reminders (Calendar app)

iPhone web apps cannot run in the background, so Petal hands its reminders to the Calendar app, which alerts you reliably.

1. In the **Calendar** app, tap **Calendars → Add Calendar** and create a calendar named **Petal**.
2. In Petal, tap **Show me** on the *🔔 Get reminders* card, or **⋯ → Reminders → Add reminders to my calendar**.
3. iOS lists the events. Choose the **Petal** calendar and tap **Add All**.
4. Make sure Calendar may alert you: **Settings → Notifications → Calendar → Allow Notifications**.

Open one of the events in Calendar: it repeats every year and has alerts such as "1 week before at 9:00".

### When you add or change people

The Calendar keeps the copy from the last time. When it is out of date, the **⋯** button gets a dot and the menu says **Update my calendar ✨**. To update without duplicate events:

1. In Calendar, tap **Calendars**, then the **ⓘ** next to *Petal*, then **Delete Calendar**.
2. Create the **Petal** calendar again.
3. In Petal, tap **⋯ → Update my calendar ✨**, choose *Petal*, then **Add All**.

Gift ideas are not part of the calendar. If you only changed gift ideas, you can skip the update.

### Backups

**Deleting the Petal icon deletes everything in it.** Keep a backup:

- **⋯ → Backup → Save a backup (.ics)** → **Save to Files** → for example *iCloud Drive*.
- To restore: **⋯ → Import (.ics or .csv)** → choose the backup → **Restore all** (your people and your settings).

The ⋯ button also gets a dot when you have 3 or more people and no backup from the last 60 days.

---

## Android

Use **Chrome** (Edge works too).

### Install it

1. Open Petal's address in Chrome.
2. Tap **Install** on the *📲 Install Petal* card. If there is no card: Chrome menu **⋮ → Add to Home screen → Install** (some versions say *Install app*).
3. Open Petal from its **icon** on the home screen or in the app drawer.
4. Add your people there.

Install first, then add people: that way the *Turn on reminders* card appears right away. (On Android the app and Chrome share their data, so nothing gets lost either way.)

### Turn on reminders (notifications)

1. Once you have added someone, tap **Turn on** on the *🔔 Turn on reminders* card, or **⋯ → Reminders → Turn on background reminders**.
2. Allow notifications when Android asks.
3. Check it: **⋯ → Reminders → Send a test notification**. A notification with the flower icon appears.

How it works: Android wakes Petal in the background about once or twice a day, and Petal shows what is due. So reminders are approximate:

- They can arrive up to 3 hours early, or a few hours late.
- Nothing arrives between 22:00 and 08:00. Reminders held back at night come the next time Android wakes Petal.
- Android only does this for an installed app that you open now and then, and only on networks the phone has used before.

### Exact times with Google Calendar (optional)

Google Calendar ignores the alerts inside imported files and uses the calendar's own default alerts instead, so set those up first:

1. In Petal: **⋯ → Reminders → Also add to my calendar (.ics)**. The file is saved to *Downloads*.
2. On a computer, open [calendar.google.com](https://calendar.google.com). Go to **Settings → Add calendar → Create new calendar** and name it **Petal**.
3. In the *Petal* calendar's settings, set **All-day event notifications**, for example *1 day before at 09:00*.
4. Go to **Settings → Import & export → Import**, choose the file (copy it from the phone first), select *Petal*, then **Import**.

To update it later, delete the *Petal* calendar in Google Calendar, create it again and import a fresh file.

### Backups

- **⋯ → Backup → Save a backup (.ics)**. The file lands in *Downloads*; keep a copy somewhere safe, such as Google Drive.
- To restore: **⋯ → Import (.ics or .csv)** → choose the backup → **Restore all** (your people and your settings).
- Clearing Chrome's data for Petal's address deletes Petal's data.

### If notifications don't arrive

- Open **⋯ → About → Diagnostics**. *Notifications* and *Periodic sync permission* should say `granted`, and *Periodic sync tags* should say `petal-reminders`.
- Notifications blocked: **Android Settings → Apps → Petal → Notifications**.
- Make sure Chrome is not restricted in Android's battery settings.
- Open Petal now and then: Android gives background time to apps you use.

---

## On a computer (Windows, macOS, Linux)

Petal works in any modern browser: open the same address. It shows the phone-sized layout in the middle of the window.

**Install it (optional):**

- **Chrome or Edge:** click the install icon at the right end of the address bar (or find *Install* in the browser menu). Petal gets its own window and shows up in the Start menu, the Dock or the app launcher.
- **Safari on a Mac** (macOS 14 or newer): **File → Add to Dock**.
- **Firefox:** use it as a normal tab or bookmark.

**Reminders:**

- **Firefox or Safari:** **⋯ → Reminders → Add reminders to my calendar**, then import the file into Google Calendar (see the Android section), Outlook or the macOS Calendar app.
- **Chrome or Edge:** install Petal first. Then **⋯ → Reminders** offers both the calendar file (*Also add to my calendar*) and desktop notifications (*Turn on background reminders*). Desktop notifications only arrive while the browser is running.
- If that calendar syncs to your phone (Google, iCloud, Outlook), your phone alerts you as well.

The computer keeps its own list of people, separate from your phone. A few texts in the app say "this phone": on a computer they mean this computer.

---

## Moving people between devices

Devices never sync on their own. To copy your people from one device to another:

1. On the device that has them: **⋯ → Backup → Save a backup (.ics)**.
2. Move the file to the other device (AirDrop, email to yourself, a cloud drive).
3. There: **⋯ → Import (.ics or .csv)** → choose the file → **People only**.

When you import a backup, Petal asks how:

- **Restore all** brings back the people *and* the backup's settings (reminders for new people, the look, the language). Use it to restore your own phone after reinstalling.
- **People only** brings the people with their gift ideas, reminders and name days, and keeps the settings of the device you import into. Use it to move or share people.

Either way, people are matched by an internal id, the newer edit wins, and nobody is deleted. Settings that belong to one device (background reminders on or off, the last backup date) never travel.

Petal also imports birthdays from other apps: calendar exports (`.ics`) with yearly birthday events, Google Contacts exports (`.csv`), and spreadsheets with first name, last name and birthday columns (Latvian headers like `vārds;uzvārds;dzimšanas diena` work too). People who are already in Petal are skipped.

## Troubleshooting

- **Diagnostics:** **⋯ → About → Diagnostics** shows the platform, the reminder method, permissions and the next 10 reminders. Take a screenshot of it when something is off.
- **iPhone shows a plain file preview instead of *Add All*:** try the share button in the preview and choose **Calendar**.
- **iPhone: my people are gone.** Was the Home Screen icon deleted, or were they added in a Safari tab? Restore your latest backup in the Home Screen app.
- **A new version:** Petal updates itself. If you are on the agenda when it does, the screen reloads once.

## Privacy

Your people are stored **only on your device**. Petal never sends them anywhere, so not even the person who hosts Petal can see them, and the app blocks requests to any other website. Backups are files you save yourself.

## Credits

Latvian name day lists: Valsts valodas centrs (Latvian State Language Centre), via
[CaptSolo/lv-namedays](https://github.com/CaptSolo/lv-namedays) (MIT).

## License

MIT, © 2026 Ralfs3glitis. See [LICENSE](LICENSE).
