# BabelOS optional Flatpak apps

BabelOS keeps Flatpak out of the base ISO. On an installed Arch-based BabelOS system, install the optional runtime with the normal signed full-system transaction:

```bash
sudo pacman -Syu --needed flatpak
```

Then use the curated, user-scoped launcher:

```bash
babel-flatpak list
babel-flatpak install firefox
babel-flatpak run firefox
babel-flatpak update
babel-flatpak remove firefox
```

The first install adds only the official Flathub user remote from `https://dl.flathub.org/repo/flathub.flatpakrepo`. Flatpak verifies the configured remote; `flatpak install` remains interactive so the user sees and confirms the operation. The launcher accepts aliases only, mapped to fixed application IDs; it does not accept arbitrary IDs, URLs, or shell commands.

Curated IDs: Firefox (`org.mozilla.firefox`), VLC (`org.videolan.VLC`), GIMP (`org.gimp.GIMP`), and LibreOffice (`org.libreoffice.LibreOffice`). Apps install into the current user's Flatpak installation, not system-wide. Log out and back in after installing Flatpak so Hyprland refreshes the Flatpak export paths; then installed desktop entries can appear in BabelOS's native Wofi launcher (`Super+Space`). You can also start an app with `babel-flatpak run <alias>`. Before launching an app, inspect its declared permissions with:

```bash
flatpak info --show-permissions org.mozilla.firefox
```

Flatpak sandboxing is not a guarantee that every app is harmless. Review permissions and publisher/remote information; do not install untrusted remotes. The shell command is for the real ISO/installed OS terminal. The static GitHub Pages demo cannot install host packages or launch host processes. Windows EXE execution remains disabled pending the separate Wine sandbox review, and Android apps still require a separately validated Waydroid runtime.
