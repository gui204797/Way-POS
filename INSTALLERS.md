# Building the Windows and Mac installers

Real `.exe` and `.dmg` installers have to be compiled *on* Windows and *on* macOS -
there's no way around that, and it's why this couldn't be done directly in chat.
This project is set up so **GitHub builds both for you automatically**, for free,
using their own Windows and Mac machines. You just need a GitHub account.

## One-time setup

1. Create a GitHub repository and push this whole project to it.
   ```
   git init
   git add .
   git commit -m "Way POS"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/way-pos.git
   git push -u origin main
   ```
2. That's it - the workflow file at `.github/workflows/build-installers.yml` is
   already in the project and needs no extra configuration to run.

## Building a release

Every time you want new installers (after changes, or your first release):

```
git tag v1.0.0
git push origin v1.0.0
```

Pushing a tag starting with `v` (like `v1.0.0`, `v1.1.0`) triggers the build.
Go to the **Actions** tab on your GitHub repo and you'll see it running - it
takes a few minutes. When it finishes, go to the **Releases** section of your
repo: you'll find `Way-POS-Setup-1.0.0.exe` and `Way-POS-1.0.0.dmg` attached,
ready to download.

Want to test a build without publishing a release? Go to the **Actions** tab,
select "Build Way POS installers," and click **Run workflow** - it'll build
both installers as downloadable artifacts on that run, without creating a
public release.

## Putting them on your website

Each installer is already a single, complete, native installer for its OS -
you don't need to zip them. Link to them directly:
- `Way-POS-Setup-1.0.0.exe` for Windows visitors
- `Way-POS-1.0.0.dmg` for Mac visitors

(Simplest approach: detect the visitor's OS with a bit of JavaScript and show
the right download button, or just show both side by side.)

## What installing actually does

- **Windows**: runs a normal setup wizard (pick install location, etc.),
  creates a Start Menu entry and a Desktop shortcut named "Way POS."
- **Mac**: opens a disk image - the user drags the Way POS icon into
  Applications, same as any other Mac app.

Either way, double-clicking the installed app starts the local server quietly
in the background and opens the POS in its own window - no browser, no
terminal, no typing commands.

## Where the data lives once installed

The database and any uploaded images are stored in the OS's normal per-user
app-data folder (not inside the app itself, since installed apps generally
can't or shouldn't write to their own program files):
- Windows: `%APPDATA%\Way POS`
- Mac: `~/Library/Application Support/Way POS`

This means updating to a newer version later won't wipe anyone's data, and
each user profile on a shared computer keeps its own separate data.

## Honest limitations, for now

- **Code signing / notarization**: right now these are *unsigned* installers.
  Windows will show a "Windows protected your PC" SmartScreen warning the
  first time someone runs it (they can click "More info" → "Run anyway" -
  this is normal for a new, unsigned app and goes away once you've built up
  reputation, or immediately once you buy a code-signing certificate).
  macOS will similarly warn that the app is from an "unidentified developer"
  unless it's notarized with an Apple Developer account ($99/year). Neither
  of these is required to make the app work - they just remove a warning
  screen, and are worth doing once you're distributing this to real
  customers.
- **Auto-update**: not wired up yet. For now, a new version means sending
  people a new installer. `electron-updater` (a companion to
  electron-builder) can add real auto-update later if you want it.
