# Changelog

All notable changes to this project are documented in this file.

## Unreleased

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.2.0] - 2026-12-30

- **Added**
  - Optional greedy opaque same-material coplanar merging of validated PVOX surface caches, preserving the default and original unit-face admission budget. (#32)

- **Changed**
  - Optional separate same-material source shading normals with crease and ambiguity guards; geometric output remains unchanged. (#36)

- **Fixed**
  - Retain a deterministic contributing normal for valid cells whose accumulated normals cancel, with explicit fallback evidence and unchanged previously valid artifact bytes. (#34)

- **Security**
  - (placeholder)

## [0.1.11] - 2026-12-13

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-12-13). Refresh published Plasius package baselines after upstream releases.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.10] - 2026-12-06

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-12-06). Refresh published Plasius package baselines after upstream releases.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.9] - 2026-12-01

- Refresh the development-only process launcher to patched cross-spawn 7.1.2 and retain Windows argument-boundary regression coverage.

- Require tokenless GitHub OIDC publication, remove legacy bootstrap credentials and preserve the package-specific build and release checks.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.8] - 2026-11-22

- Consume the verified upstream security releases from the weekly dependency rollout; retain existing runtime contracts.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.7] - 2026-11-22

- Refresh supported npm dependency and security tooling baselines; preserve runtime API contracts (weekly maintenance, 2026-11-22).

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.6] - 2026-10-18

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-18). Refresh published Plasius package baselines after upstream releases.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.5] - 2026-10-11

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-11). Refresh published Plasius package baselines after upstream releases.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.4] - 2026-10-04

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-10-04). Refresh published Plasius package baselines after upstream releases.

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.3] - 2026-09-28

- Refresh npm dependency lockfile to current supported stable versions (weekly maintenance, 2026-09-28). Refresh published Plasius package baselines after upstream releases.

- **Added**
  - (placeholder)

- **Changed**
  - Refreshed compatible @plasius/* lockfile resolutions to the latest published releases.
 - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.2] - 2026-08-31

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - (placeholder)

- **Security**
  - (placeholder)

## [0.1.1] - 2026-08-31

- **Added**
  - (placeholder)

- **Changed**
  - (placeholder)

- **Fixed**
  - Prevent project npm configuration from overriding authenticated user and
    production release credentials, and bind the one-time first-publication
    recovery to the next immutable release.
  - Cut a new release version when an incomplete version tag belongs to a
    different immutable commit instead of attempting to reuse or rewrite it.

- **Security**
  - (placeholder)

## [0.1.0] - 2026-08-30

- Add deterministic bounded PVOX 1.0 shell compilation, independent validation,
  CPU four-view review rendering, browser decoding, and disposable surface-cache
  generation for the ChatGPT-to-GPU-Demo demonstration.
- Fail closed on compiler-profile drift, nonzero section padding, spatial-limit
  violations, and inconsistent ROOT/LEVL/NODE/BRIK hierarchy closures; bind the
  exact verified-document profile into compilation identity.
- Run full validation and package-inventory checks for trusted same-repository
  pull requests while rejecting external-fork execution.
- Include one decoded PVOX surface-palette index per disposable cache vertex so
  compatibility renderers can preserve surface-property groups.
- Prevent the read-only checkout credential from overriding the narrowly scoped
  release-prep GitHub App token during approved CD branch creation.
- Retry protected release-metadata merges while required checks complete so
  approved CD can proceed when repository auto-merge is disabled.
- Run pull-request and exact-main validation on GitHub-hosted Linux so release
  gates cannot wait on an unavailable self-hosted runner.
- Align GitHub CI, release preparation, immutable package sealing, npm OIDC
  publication, privacy checks, and first-publication safeguards with the
  released `@plasius/schema` v1.4.2 package template.
- Make dependency-tree auditing fail closed and pin patched build-tool
  transitive versions used by the release path.


[0.1.0]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.0
[0.1.1]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.1
[0.1.2]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.2
[0.1.3]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.3
[0.1.4]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.4
[0.1.5]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.5
[0.1.6]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.6
[0.1.7]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.7
[0.1.8]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.8
[0.1.9]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.9
[0.1.10]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.10
[0.1.11]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.1.11
[0.2.0]: https://github.com/Plasius-LTD/gpu-model-voxel/releases/tag/v0.2.0
