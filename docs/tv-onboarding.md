# Onboarding a TV: converting it into a signage screen

For our installers. One TV takes about 30–45 minutes. Written for the VW (Visio World) Android TV we use today
(Android 9, locked down: no ADB, so no device owner). Other TVs work the same way unless noted.

**What "onboarding" means:** the TV stops being a normal TV and becomes a locked screen that boots straight into our
player, plays ads from its own storage, stays connected through its own 4G router, and can only be managed by us from
the dashboard.

---

## 0. Before you leave the office

In the dashboard (admin login):

- [ ] The **venue** exists (Settings → Venues). Check its name, city and timezone: ad schedules follow the venue timezone.
- [ ] Decide the TV's **name**, for example `Cafe Aroma – Counter`. Use the same pattern for every screen.
- [ ] A **group** exists if the TV belongs to one (optional).
- [ ] The **newest player app** is uploaded (Settings → Player app releases). Note its version.

Bring:

- [ ] The player APK on a **USB stick** (file name like `SignagePlayer-TV.apk`, the newest version).
- [ ] A **4G router** (TP-Link TL-MR100) with a **data SIM** that has data and a valid recharge, a short **LAN cable**, and a
  power strip. One SIM and one router per screen.
- [ ] The TV's **remote**. You keep it at the end (see section 7).
- [ ] This checklist, printed.

## 1. At the venue: place, power, internet

1. Mount or place the TV where the customer wants it. Plug the **TV and the router into the same power strip**.
2. Put the SIM in the router, power it on, and put the router **out of reach** (behind or above the TV) where it gets
   signal. You want 3+ bars. If it's weak, move it or fit bigger antennas before going on.
3. Connect the router to the TV's **LAN port** with the cable (best). If the TV has no LAN port, connect it to the
   router's own Wi-Fi (give each router its own hidden network name and password). **Never use the venue's Wi-Fi.**
4. Check the TV can reach the internet (open any online app, or continue and watch for the pairing code in step 3).

## 2. Install the player

1. Plug the USB stick into the TV and open the TV's file manager.
2. Open the APK and install it. If the TV asks, allow **Install unknown apps** for the file manager.
3. Open **Signage Player**. It shows a **pairing code** on a full-screen page.

## 3. Set the TV up (do this BEFORE pairing: no code needed yet)

Until the TV is paired and has synced once, its hidden admin screen opens without a code. After that it needs a one-time
code from the dashboard. So do the setup now.

1. Open the admin screen: press **OK on the remote 5 times quickly** (or press Back), then choose **Settings**. **Allow the Location prompt**: without it the TV cannot list Wi-Fi networks and the dashboard's *Scan now* returns nothing.
2. **Wi-Fi:** only if you're not using the LAN cable. Tap **Choose from nearby networks**, allow Location if asked (Android hides Wi-Fi names without it; also switch Location on in the TV's settings if the list is empty), pick the network, type the password, then *Save & connect*. You can still type the name by hand for a hidden network.
3. **Launcher lock (Accessibility):** open it, switch **Signage Player ON**, allow it. This makes the TV go straight to the
   ads on boot instead of showing the TV home first.
4. **Display over other apps:** open it, switch **Signage Player ON**.
5. **Set Signage Player as Home:** open it, pick **Signage Player**, tick **Always** if asked. After this the TV boots into
   the ads and the Home button returns to them.
6. Press **Close**.

**TV Factory Menu (power on after a cut):** open the TV's Factory Menu from its own menu, go to
*General Setting → Power Mode* and set it to **Power On**. Don't touch Panel, Aging, EMC, Restore or Clean settings.

## 4. Pair it in the dashboard

1. Dashboard → **Screens** → pair the screen with the code shown on the TV.
2. Set the **name**, **venue** and **group** from step 0.
3. Within about a minute the TV syncs, loads its ads and shows them.

## 5. Check it works (do not skip)

- [ ] The screen shows **Online** and a recent *Last seen* in the dashboard.
- [ ] Its page shows the **Wi-Fi / signal** and **TV IP**, and the **TV health** card has a score.
- [ ] **Capture now** (Screenshot) shows what's on the TV.
- [ ] The ad you expect is in the TV's **loop** and plays. Test ads that target this venue appear here too.
- [ ] **Power-cut test:** unplug the TV and the router power strip, wait 10 seconds, plug it back in. The TV must turn on by
  itself and be playing ads again within about 1–2 minutes, and the dashboard must show it online again.
- [ ] Press the remote's **Home** button: you land back on the ads.

## 6. The access code (how to get into the admin screen later)

Each TV has its own **TV access code** (dashboard → the screen's page → *TV access code*). It works **once**: after it's
used, a new code appears automatically. Give it only to the person standing at the TV.

On the TV: press **OK 5 times** → type the code → *Settings*.

There is **no way to exit to the TV's home screen** any more. If a TV truly needs to be taken out of service, that is a
factory reset done by us.

## 7. Handover

- [ ] **Take the remote with you** (or tell the owner not to use it). The remote's own Settings and Input buttons are the
  weakest point; the less the venue touches them, the better.
- [ ] Tell the owner: *don't unplug the TV or router, don't change the Wi-Fi, don't press buttons on the remote.*
- [ ] Hide or secure the router and cables.
- [ ] Photograph the installation (TV, router, SIM number) and add the SIM's recharge date to the SIM sheet.
- [ ] Note the venue's contact person and number.

---

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| No pairing code on the TV | No internet. Check the router lights and signal, SIM data and recharge, and the cable. |
| Pairing code expired | Close the app and open **Signage Player** again from the TV's app list. A new code appears. |
| TV shows its home screen after boot | Launcher lock (Accessibility) or Set-as-Home wasn't done. Redo steps 3.3 and 3.5. |
| Screen turns on slowly after a power cut | Launcher lock is off, or the Factory Menu Power Mode isn't *Power On*. |
| Dashboard says **Offline** | Router or SIM problem, or a power cut. If the router is up, check data balance and signal. The TV keeps playing cached ads meanwhile. |
| New ads don't show | Check the ad is approved, active, and targets this screen, its venue or its group. Use *Refresh content* on the screen's page. |
| Wrong code or "already used" | Each code works once. Open the screen's page, read the current code, or press *Generate new code*. |
| Need to change the TV's Wi-Fi | Screen's page → **Wi-Fi / network** → pick the network → Connect. If the TV is offline, use the access code and the admin screen on the TV. |

## What to never do

- Don't use the venue's Wi-Fi as the TV's only connection.
- Don't leave the remote at the venue.
- Don't give out an access code by phone or message to anyone but the person at the TV, and don't reuse an old one.
- Don't touch the Factory Menu settings listed in step 3.
