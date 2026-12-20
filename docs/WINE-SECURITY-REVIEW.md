# BabelOS Wine sandbox security review (MVP-3c)

**Decision: NO-GO — arbitrary Windows executable installation and execution remain disabled.**

Review scope: the generated `babel-wine` wrapper in `src/os/buildkit.ts`, its Bubblewrap namespace and mounts, and the CI checks in `.github/workflows/iso.yml`. This is a design review, not a penetration test, formal audit, or proof of isolation.

## Evidence reviewed

Manual ISO workflow run [`50206293816`](https://github.com/CehennemGibiyim/BabelOS/actions/runs/50206293816) succeeded for ISO materialization/build, boot smoke, install smoke, and `wine-sandbox-smoke`. The latter ran the actual `babel-wine verify` inside Bubblewrap and confirmed both:

- A host-home sentinel was not readable from the sandbox.
- A listener bound on host `127.0.0.1` was unreachable from the sandbox network namespace.

The same job's Wine/Weston process smoke passed and cleaned up its bounded process tree. These results cover the tested paths only; they do not demonstrate resistance to a hostile Windows binary or a kernel/compositor exploit.

## Threat surface and limits

- **Wayland compositor socket:** binding the session socket gives a sandboxed client access to the compositor's client protocol. It is not a private display or a security boundary against same-session UI abuse, protocol implementation bugs, input/display interaction, or denial of service. Current headless CI proves process startup, not successful GUI protocol behavior or confinement of window interaction.
- **DRM render nodes:** any available `/dev/dri/renderD*` node is exposed through `--dev-bind`. This increases kernel/GPU driver attack surface and could allow resource abuse. CI does not validate real GPU behavior or device policy.
- **Host mounts:** `/usr` and `/etc` are read-only, but readable host configuration and binaries remain an information surface. The host home and D-Bus are not mounted; sentinel test is useful evidence for that explicit boundary, not proof that no host data is reachable through other interfaces.
- **Network:** `--unshare-all` includes a private network namespace; the loopback negative test verifies the host listener case. It does not test every kernel networking path or privileged host service reachable through future mounts/devices.
- **Resource exhaustion:** the wrapper currently has no cgroup CPU, memory, swap, or process-count limits, no per-prefix storage quota, and no bounded file descriptor/open-file policy. `--die-with-parent` and CI's external timeout are not production resource quotas. A process can consume user/session resources even when filesystem and network isolation work.
- **Lifecycle:** user logout, compositor restart, hung GUI clients, Wine wineserver children, and cleanup under forced termination need validation on an actual target session. CI's process smoke is not a GUI lifecycle certification.

## Required before reconsidering the gate

1. Keep `install` and `run` failing closed and keep EXE detections unsupported in the UI/runtime.
2. Design enforceable per-process cgroup limits (CPU, memory/swap, `pids.max`) and storage/file limits, with safe failure if limits cannot be applied; verify effective limits from inside and outside the sandbox. Do not rely on a shell timeout alone.
3. Reassess whether arbitrary Wine clients should receive the user's real Wayland socket or DRM nodes. Prefer a separately confined compositor/proxy and explicit device allow-list; if that cannot be provided, document the residual same-user risk and do not claim hostile-app isolation.
4. Add adversarial tests for cgroup limits, termination/cleanup, mount/device exposure, environment clearing, path traversal, symlink cases, and compositor restart; execute on supported Arch hardware/VM with a real GUI session as well as CI.
5. Obtain an independent security review of the final implementation and update this decision with review evidence. Only then consider opening the gate.

## Current result

No executable feature was enabled by this review. BabelOS has CI evidence for host-home and loopback negative tests, but lacks production resource bounds and a defensible Wayland/GPU confinement story. The MVP-3c gate therefore remains **open / not satisfied**. No native Arch hardware verification has been performed.
