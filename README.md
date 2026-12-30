# @plasius/gpu-model-voxel

Browser-safe deterministic tooling for the Plasius PVOX model format.

The first public profile compiles a verified, static triangle document into a
single-partition, shell-mode, LOD0 PVOX 1.0 artifact. It independently validates
the artifact, decodes its surface field, renders four deterministic review PNGs,
and can derive a disposable exposed-voxel mesh for compatibility demos.

PVOX remains the immutable asset of record. The derived triangle cache is never
catalogued and is not native sparse-field renderer evidence.

## Feature gate

Consumers must evaluate `asset.pipeline.pvox-models.enabled` before invoking
the compiler or exposing PVOX assets. This package does not evaluate remote
flags itself.

## Bounded v0 profile

- PVOX 1.0, little endian, 8×8×8 bricks, 64-KiB pages.
- One partition and one visible LOD.
- `shell` geometry with at most 200,000 source triangles.
- Base-colour/material factors only; no runtime texture/image dependency.
- At most 64 cells on the longest axis and 262,144 occupied surface voxels.
- At most 512 bricks, hierarchy depth 3, 585 hierarchy nodes, and 4,521,984
  artifact bytes (69 complete pages) for this closed 64³ profile.
- `static-render-v1` only. Physical/destruction/deformation capabilities are
  explicitly unsupported.
- Compiler input must be the exact
  `plasius.gpu-model-static-demo/1` verified-document projection; that profile
  identifier is included in the compilation-input hash.

Malformed inputs fail closed. Unknown sections/codecs, invalid hashes,
overlapping ranges, duplicate or unsorted bricks, unbounded runs, non-finite
coordinates, nonzero alignment padding, inconsistent spatial bounds, invalid
hierarchy ancestry, and trailing bytes are rejected before large allocation.

## Public API

```ts
import {
  compilePvoxStaticShellV1,
  validatePvoxV1,
  renderPvoxReviewViewsV1,
  createPvoxSurfaceMeshV1,
} from "@plasius/gpu-model-voxel";
```

The disposable surface cache includes a surface-palette index for every
emitted vertex, allowing compatibility renderers to retain the decoded PVOX
colour, roughness, metallic, specular, and emission grouping without making
the triangle cache a catalog artifact.

For an opt-in compact surface cache:

```ts
const mesh = createPvoxSurfaceMeshV1(decoded, { faceMerging: "greedy" });
```

Greedy meshing is limited to wholly opaque palettes (alpha exactly 1), and combines only adjacent coplanar exposed unit faces with the
same surface-palette index into rectangles. It does not modify the PVOX
artifact, authored pose, grid, materials, voxel occupancy, collision semantics
or derived bounds. Corners are evaluated from integer-grid coordinates to
avoid accumulated rounding at shared edges. If any palette entry is non-opaque, the opt-in also keeps legacy triangles. For externally assigned blend/transmission materials (even if the PVOX palette is opaque), explicitly use "none". Triangulation affects per-triangle source-over sorting. The default ("none") keeps
the original per-face vertex ordering and exact output. Greedy may change
triangulation and vertex ordering, so do not rely on old vertex indices.
The unit-face `maximumFaces` preflight limit applies before merging; this is
not an admission bypass. Surface simplification does not eliminate occluded
faces in screen space, and native shadow/pixel equivalence is approximate
rather than guaranteed bit identical. It is not a new PVOX wire format or
a mixed-resolution occupancy representation.

See [ADR 0001](./docs/adrs/adr-0001-pvox-static-preview-boundary.md)
and [TDR 0001](./docs/tdrs/tdr-0001-pvox-v1-record-layouts.md) for the
closed demo profile and exact records.

## Development

Use Node.js 24.18.0.

```sh
npm ci
npm run lint
npm run typecheck
npm run test:coverage
npm run build
npm run pack:check
```

## Release integrity

GitHub CI and CD follow the released `@plasius/schema` v1.4.2 package
template, using privacy checks, exact-main validation, immutable tarball and
SBOM sealing, provenance, and npm OIDC. Every release now requires the hosted
OIDC publisher with distinct empty npm configs; the former bootstrap input and
credential path are permanently removed. See the [publication design](docs/design/tokenless-npm-publication.md)
and [ADR 0002](docs/adrs/adr-0002-tokenless-npm-publication.md).
Release preparation advances to a new version
instead of rewriting an incomplete release tag that belongs to an earlier
immutable commit.

## Licence

Apache-2.0. See [LICENSE](./LICENSE).

### Opposing source normal cancellation

A valid thin or double-sided shell can contain opposing contributing triangle
normals in a single occupied cell. If their finite sum is degenerate, the
compiler retains the first actual normal in canonical triangle order
(material, positions, normalized normal). Occupancy, selected palette,
coverage and resource limits are unchanged. This is a deterministic
representative normal for an ambiguous cell, not evidence of a unique
physical surface direction. The compilation evidence adds
`normal-cancellation-fallback-voxels:<count>` only when used and binds a
separate normal-cancellation compiler algorithm identity to the input
closure. Previously successful input artifacts retain the legacy compiler
identity and byte output. Individual invalid source triangles and
non-finite or over-budget input still reject. Shading/physics consumers
must not infer an exact double-sided normal from the chosen sample.
### Optional source-normal shading (render only)

```ts
import { createPvoxSurfaceMeshV1, createPvoxShadingNormalsV1 } from "@plasius/gpu-model-voxel";

const mesh = createPvoxSurfaceMeshV1(decoded);
const shadingNormals = createPvoxShadingNormalsV1(decoded, mesh, {
  mode: "source",
  compilationEvidence: evidence, // trusted compiler evidence for this exact artifact
  strength: 0.82,
  creaseDegrees: 35,
});
// Only the renderer consumes shadingNormals. Collision and queries keep mesh.normals.
```

Source shading is explicit for curated opaque character/organic assets. The
default returns a copy of flat geometric normals; missing or mismatched
compiler evidence, recorded normal-cancellation ambiguity, or a nonopaque
palette also retains flat normals. External blend/transmission materials
must remain flat unless independently qualified. Keep authored bricks,
tools and other intentionally sharp surfaces in flat mode.

Only finite, same-material coherent corner-neighbor source normals are
combined, in the outward geometric hemisphere, with a configurable crease
limit. For a curated per-material character look, provide `surfaceSettings: [{surfaceIndex, strength, creaseDegrees}]`; only those exact palette IDs are enabled, with omitted settings inheriting the model defaults. The palette IDs are artifact-specific; author and verify them for each tier. Unit and larger same-material rectangles are accepted; the helper
validates their integer-grid exposed material coverage. The existing shader
can interpolate these shading normals at rasterization; a large merged face
approximates the field using its corner values, not every omitted unit face.
Store/manage the separate normal array within existing model budgets
(12 bytes per unique vertex); no extra submitted vertices, positions,
occupancy, palette, triangle indices, or artifact identity are changed.
This changes lighting, not silhouette topology, bevel geometry or physical
normals. Shadow receiver bias may depend on the shading direction, so
validate visual/shadow behaviour on the target renderer and device.
