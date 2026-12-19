# Omni-AI OS — mevcut BabelOS'a entegrasyon planı

Bu yol haritası **ayrı demo/Pages ürünü oluşturmaz**. İstenen yetenekler mevcut BabelOS masaüstü kabuğu ve Arch ISO'suna eklenecek; web uygulaması, Electron paketi, buildkit, updater, installer ve servisler korunacak. Entegrasyon noktaları `src/apps/Store.tsx`, `Assistant.tsx`, `Settings.tsx`, `src/os/runtime.ts` ve `src/os/buildkit.ts`'tir. Bu belge plan/şablondur; henüz uygulanmış veya üretime hazır installer iddiası değildir.

## Katmanlar ve onay sınırı

```text
Web UI / Electron UI
      │ Unix domain socket; kullanıcı oturumu; JSON-RPC (şema + boyut sınırı)
      ▼
omni-sessiond (unprivileged user service; allowlisted verbs only)
      ├─ Flatpak user install / remove
      ├─ AppImage metadata + user applications directory
      ├─ per-app Wine prefix (no network by default; bubblewrap policy)
      ├─ Waydroid status / user-approved APK install (if supported)
      ├─ Ollama / llama.cpp local endpoint (opt-in, loopback only)
      └─ .desktop watcher → catalog/icon metadata, never execute discovered file
      │ narrow polkit actions, only if system-level action is unavoidable
      ▼
root broker (minimal, audited, fixed argv; no shell interpolation)
```

UI never receives root, shell, arbitrary paths, arbitrary URLs or package-manager command strings. Each operation shows exact app, source, permissions, size, prefix/container and rollback limits before an explicit confirm. Network downloads require a visible source and signature/checksum verification. Lock concurrent package transactions; log redacted audit events. Cancellation cleans staging but does not falsely claim rollback after package changes.

## Platform strategy

| Profile | First adapter | Constraints and truthful UX |
|---|---|---|
| Linux native | Flatpak user installation; AppImage as opt-in executable with user review; distro packages only through a distro adapter | Flatpak remotes/signatures and sandbox permissions visible. Snap is optional, not assumed present. Never mix distro repositories. |
| Windows | Wine/Proton, one prefix per app under user data; app metadata, no implicit global winetricks | Compatibility varies by app/version/GPU. DXVK/VC runtimes only from reviewed sources and with license/provenance disclosure. Bubblewrap/seccomp filesystem/network policy; arbitrary EXE execution remains blocked until independent threat review. |
| Android | Waydroid only when kernel binder/ashmem or current binder requirements, graphics and session are verified | APK provenance/signature shown; no “universal Android support”. CI package discovery does not prove device compatibility. |
| Heavy/incompatible | VM suggestion only; explicit image/source and storage/network disclosure | GPU passthrough depends on IOMMU, device groups, firmware and second GPU; no one-click guarantee. No guest OS image redistributed without rights. |
| Apple ecosystems | Compatibility marked unavailable unless lawful/technical route exists | macOS/iOS licensing, hardware, signing and DRM restrictions. Offer web/open alternatives; never claim native compatibility. |

## Local AI contract

**Implemented first in the existing BabelOS shell:** Settings → AI now has a strict local-only switch. In this mode cloud providers and non-loopback Ollama endpoints are blocked; it selects localhost Ollama when reachable or the built-in Nucleus engine otherwise. The default remains unchanged until the user opts in, preserving existing settings and provider behavior.

- Default disabled. User chooses Ollama or llama.cpp and an already-downloaded model; model license, RAM/VRAM/storage needs displayed before download/use.
- Connect only to `127.0.0.1` / Unix socket, no cloud fallback, telemetry, paid API or hidden model download. Network denial is a normal supported mode.
- Assistant may propose actions; installation/removal/settings mutations always return a preview plan and require confirmation. Files are indexed only after explicit folder consent. No silent shell execution.
- Mevcut BabelOS web kabuğunda kural tabanlı yerel eylemler AI sağlayıcısından ayrı, çevrimdışı çalışabilen bir komut yönlendiricisi olarak uygulanmalı.

## Desktop integration roadmap

1. Extend the existing BabelOS desktop shell and apps. Keep settings, files, store, AI, extension signing, snapshots and security controls in the current product; do not fork a parallel shell or remove existing features.
2. Add a schema-validated user-session service communicating over a private Unix socket. Electron main process can be a client, never a root authority.
3. Implement read-only capabilities first: installed app inventory, compatibility reasons, service/model status, `.desktop` metadata watcher.
4. Add Flatpak user install/remove with transaction lock, signature/source validation, cancellation and rollback limitations surfaced. Keep native package manager adapter disabled by default until per-distro policy exists.
5. Add AppImage quarantine/review; do not auto-run newly discovered desktop files. Watch only user applications directories, debounce events, cap file size and parse desktop-entry fields without shell expansion.
6. Add per-app Wine prefix behind NO-GO until threat model, sandbox escape tests, malicious installer tests, update provenance and independent review pass. This repository currently records Wine EXE execution as NO-GO; keep that gate.
7. Add Waydroid only after CI package provenance plus real hardware/kernel matrix; APK execution is separately gated.
8. Add local AI adapter after offline tests, model-license review, prompt-injection tests against user files, and action-confirmation coverage.
9. Run QEMU integration tests, distro matrix, permission-denial/error/offline/cancel tests, then device matrix. Never report QEMU as physical hardware evidence.

## Reference file/watcher rules

A future watcher should: use inotify/portal on user-owned app directories only; canonicalize and constrain paths to approved roots; parse `.desktop` files as data; reject `Exec=` shell metacharacter expansion and never invoke it during discovery; avoid reading home contents; provide pause/remove controls; emit only local metadata. Flatpak refs, Wine prefixes and Waydroid APKs need separate storage/backup policies. Snapper snapshots cover only configured subvolumes and are not whole-user-data backups.

## Acceptance checklist

- [ ] No external/paid API, cloud fallback, analytics, or hidden network request.
- [ ] User-service socket is private; authorization, schema, limits, cancellation and replay/race protections tested.
- [ ] Root operations are a tiny fixed-argument allowlist with polkit; no shell command strings.
- [ ] Installation source, signature, permissions, disk/storage, network and rollback limitations shown before confirmation.
- [ ] Flatpak, AppImage, Wine, Waydroid, VM, model and `.desktop` discovery each have distinct policies.
- [ ] Remove/rollback tested with interruption and partial failure; user data preservation documented.
- [ ] Offline mode supported; security review and real hardware matrix completed before compatibility claims.
