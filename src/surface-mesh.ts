import { PVOX_MAX_ABSOLUTE_COORDINATE_METRES } from "@plasius/asset-contracts";

import type {
  PvoxDecodedV1,
  PvoxSurfaceMeshV1,
  Vec3,
} from "./types.js";
import { PVOX_STATIC_PREVIEW_LIMITS_V1 } from "./voxelize.js";

export interface PvoxSurfaceMeshOptionsV1 {
  readonly maximumFaces?: number;
  /** Merge same-surface coplanar unit faces into rectangles, retaining exact coverage. */
  readonly faceMerging?: "none" | "greedy";
}

const FACE_DEFINITIONS = Object.freeze([
  { delta: [1, 0, 0] as const, normal: [1, 0, 0] as const, u: [0, 1, 0] as const, v: [0, 0, 1] as const },
  { delta: [-1, 0, 0] as const, normal: [-1, 0, 0] as const, u: [0, 0, 1] as const, v: [0, 1, 0] as const },
  { delta: [0, 1, 0] as const, normal: [0, 1, 0] as const, u: [0, 0, 1] as const, v: [1, 0, 0] as const },
  { delta: [0, -1, 0] as const, normal: [0, -1, 0] as const, u: [1, 0, 0] as const, v: [0, 0, 1] as const },
  { delta: [0, 0, 1] as const, normal: [0, 0, 1] as const, u: [1, 0, 0] as const, v: [0, 1, 0] as const },
  { delta: [0, 0, -1] as const, normal: [0, 0, -1] as const, u: [0, 1, 0] as const, v: [1, 0, 0] as const },
] as const);

function key(x: number, y: number, z: number): string {
  return `${x}:${y}:${z}`;
}

function corner(centre: Vec3, normal: Vec3, u: Vec3, v: Vec3, uSign: number, vSign: number, half: number): Vec3 {
  return [
    centre[0] + (normal[0] + u[0] * uSign + v[0] * vSign) * half,
    centre[1] + (normal[1] + u[1] * uSign + v[1] * vSign) * half,
    centre[2] + (normal[2] + u[2] * uSign + v[2] * vSign) * half,
  ];
}

function preflightDecoded(decoded: PvoxDecodedV1): Set<string> {
  if (!decoded || typeof decoded !== "object" || !/^[0-9a-f]{64}$/u.test(decoded.artifactSha256)
    || !Array.isArray(decoded.gridDimensions) || decoded.gridDimensions.length !== 3
    || decoded.gridDimensions.some((dimension) => !Number.isSafeInteger(dimension)
      || dimension < 1 || dimension > PVOX_STATIC_PREVIEW_LIMITS_V1.maximumLongestAxisCells)
    || !Number.isFinite(decoded.cellSizeMetres) || decoded.cellSizeMetres <= 0
    || decoded.cellSizeMetres > PVOX_MAX_ABSOLUTE_COORDINATE_METRES * 2
    || !Array.isArray(decoded.origin) || decoded.origin.length !== 3
    || decoded.origin.some((coordinate, axis) => !Number.isFinite(coordinate)
      || Math.abs(coordinate) > PVOX_MAX_ABSOLUTE_COORDINATE_METRES
      || Math.abs(coordinate + decoded.gridDimensions[axis]! * decoded.cellSizeMetres) > PVOX_MAX_ABSOLUTE_COORDINATE_METRES)
    || !Array.isArray(decoded.surfaces) || decoded.surfaces.length < 1
    || decoded.surfaces.length > PVOX_STATIC_PREVIEW_LIMITS_V1.maximumMaterials
    || decoded.surfaces.some((surface, surfaceIndex) => !surface || surface.surfaceIndex !== surfaceIndex
      || !Array.isArray(surface.baseColor) || surface.baseColor.length !== 4
      || surface.baseColor.some((component: number) => !Number.isFinite(component) || component < 0 || component > 1))
    || !Array.isArray(decoded.voxels) || decoded.voxels.length < 1
    || decoded.voxels.length > PVOX_STATIC_PREVIEW_LIMITS_V1.absoluteMaximumOccupiedVoxels) {
    throw new Error("Decoded PVOX is outside the bounded static-preview profile.");
  }
  const gridCapacity = decoded.gridDimensions[0] * decoded.gridDimensions[1] * decoded.gridDimensions[2];
  if (decoded.voxels.length > gridCapacity) throw new Error("Decoded PVOX exceeds its declared grid capacity.");
  const occupied = new Set<string>();
  const centreTolerance = Math.max(1e-9, decoded.cellSizeMetres * 1e-9);
  for (const voxel of decoded.voxels) {
    if (!voxel || !Array.isArray(voxel.grid) || voxel.grid.length !== 3
      || voxel.grid.some((coordinate: number, axis: number) => !Number.isSafeInteger(coordinate)
        || coordinate < 0 || coordinate >= decoded.gridDimensions[axis]!)
      || !Array.isArray(voxel.centre) || voxel.centre.length !== 3
      || voxel.centre.some((coordinate: number, axis: number) => !Number.isFinite(coordinate)
        || Math.abs(coordinate - (decoded.origin[axis]! + (voxel.grid[axis]! + 0.5) * decoded.cellSizeMetres)) > centreTolerance)
      || !Number.isSafeInteger(voxel.surfaceIndex) || voxel.surfaceIndex < 0 || voxel.surfaceIndex >= decoded.surfaces.length) {
      throw new Error("Decoded PVOX contains an invalid voxel sample.");
    }
    const voxelKey = key(voxel.grid[0], voxel.grid[1], voxel.grid[2]);
    if (occupied.has(voxelKey)) throw new Error("Decoded PVOX contains a duplicate voxel address.");
    occupied.add(voxelKey);
  }
  return occupied;
}

type Face = (typeof FACE_DEFINITIONS)[number];
type Quad = { readonly corners: readonly Vec3[]; readonly normal: Vec3; readonly surfaceIndex: number };
type Plane = { readonly face: Face; readonly coordinate: number; readonly material: number; readonly tiles: Set<number> };

/** Group integer-grid cells by oriented plane and exact material identity; never merge diagonally. */
function mergeExposedFaces(decoded: PvoxDecodedV1, occupied: Set<string>, faceCount: number): Quad[] {
  const planes = new Map<string, Plane>();
  const stride = Math.max(...decoded.gridDimensions);
  for (const voxel of decoded.voxels) {
    const [x, y, z] = voxel.grid;
    for (const face of FACE_DEFINITIONS) {
      if (occupied.has(key(x + face.delta[0], y + face.delta[1], z + face.delta[2]))) continue;
      const axis = face.normal.findIndex((value) => value !== 0);
      const uAxis = face.u.indexOf(1), vAxis = face.v.indexOf(1);
      const plane = voxel.grid[axis]! + (face.normal[axis]! > 0 ? 1 : 0);
      const id = `${axis}:${face.normal[axis]}:${plane}:${voxel.surfaceIndex}`;
      let entry = planes.get(id);
      if (!entry) {
        entry = { face, coordinate: plane, material: voxel.surfaceIndex, tiles: new Set<number>() };
        planes.set(id, entry);
      }
      entry.tiles.add(voxel.grid[vAxis]! * stride + voxel.grid[uAxis]!);
    }
  }
  const quads: Quad[] = [];
  let covered = 0;
  for (const id of Array.from(planes.keys()).sort()) {
    const { face, coordinate, material, tiles } = planes.get(id)!;
    const axis = face.normal.findIndex((value) => value !== 0);
    const uAxis = face.u.indexOf(1), vAxis = face.v.indexOf(1);
    const limitU = decoded.gridDimensions[uAxis]!, limitV = decoded.gridDimensions[vAxis]!;
    for (const tile of Array.from(tiles).sort((a, b) => a - b)) {
      if (!tiles.has(tile)) continue;
      const u = tile % stride, v = Math.floor(tile / stride);
      let w = 1, h = 1;
      while (u + w < limitU && tiles.has(v * stride + u + w)) w += 1;
      while (v + h < limitV) {
        let complete = true;
        for (let col = 0; col < w; col += 1) {
          if (!tiles.has((v + h) * stride + u + col)) { complete = false; break; }
        }
        if (!complete) break;
        h += 1;
      }
      for (let row = 0; row < h; row += 1) for (let col = 0; col < w; col += 1) {
        if (!tiles.delete((v + row) * stride + u + col)) throw new Error("PVOX merged-face coverage is inconsistent.");
        covered += 1;
      }
      const cornerAt = (du: number, dv: number): Vec3 => {
        const grid = [0, 0, 0];
        grid[axis] = coordinate; grid[uAxis] = u + du; grid[vAxis] = v + dv;
        // Identical integer-grid coordinates always round through the same expression,
        // even at a T-junction between a merged and an unmerged face.
        return [
          decoded.origin[0] + grid[0]! * decoded.cellSizeMetres,
          decoded.origin[1] + grid[1]! * decoded.cellSizeMetres,
          decoded.origin[2] + grid[2]! * decoded.cellSizeMetres,
        ];
      };
      quads.push({ corners: [cornerAt(0, 0), cornerAt(w, 0), cornerAt(w, h), cornerAt(0, h)], normal: face.normal, surfaceIndex: material });
    }
  }
  if (covered !== faceCount) throw new Error("PVOX merged-face coverage is inconsistent.");
  return quads;
}

/** Creates a disposable triangle cache solely from independently decoded PVOX voxels. */
export function createPvoxSurfaceMeshV1(
  decoded: PvoxDecodedV1,
  options: PvoxSurfaceMeshOptionsV1 = {},
): PvoxSurfaceMeshV1 {
  const maximumFaces = options.maximumFaces ?? 500_000;
  if (!Number.isSafeInteger(maximumFaces) || maximumFaces < 1 || maximumFaces > 2_000_000) {
    throw new Error("maximumFaces must be a bounded positive integer.");
  }
  const faceMerging = options.faceMerging ?? "none";
  if (faceMerging !== "none" && faceMerging !== "greedy") throw new Error("faceMerging must be none or greedy.");
  const occupied = preflightDecoded(decoded);
  const half = decoded.cellSizeMetres / 2;
  let faceCount = 0;
  for (const voxel of decoded.voxels) {
    for (const face of FACE_DEFINITIONS) {
      if (!occupied.has(key(
        voxel.grid[0] + face.delta[0],
        voxel.grid[1] + face.delta[1],
        voxel.grid[2] + face.delta[2],
      ))) faceCount += 1;
      if (faceCount > maximumFaces) throw new Error("PVOX-derived surface cache exceeds the face budget.");
    }
  }
  if (faceCount === 0) throw new Error("PVOX-derived surface cache contains no exposed faces.");
  // The admission limit above counts unit faces before merging. An opt-in cache
  // cannot admit a larger input merely because its final mesh is smaller.
  // Source-over renderers sort triangles; replacing small blended triangles
  // with larger ones is not equivalent even when physical coverage matches.
  // Preserve the legacy triangle ordering for any potentially blended palette.
  const merged = faceMerging === "greedy" && decoded.surfaces.every(surface=>surface.baseColor[3]===1)
    ? mergeExposedFaces(decoded, occupied, faceCount) : undefined;
  const outputFaceCount = merged?.length ?? faceCount;
  const positions = new Float32Array(outputFaceCount * 4 * 3);
  const normals = new Float32Array(outputFaceCount * 4 * 3);
  const colors = new Float32Array(outputFaceCount * 4 * 4);
  const surfaceIndices = new Uint32Array(outputFaceCount * 4);
  const indices = new Uint32Array(outputFaceCount * 6);
  let emittedFaceCount = 0;
  const emit = (corners: readonly Vec3[], normal: Vec3, surfaceIndex: number): void => {
    const surface = decoded.surfaces[surfaceIndex];
    if (!surface) throw new Error("Decoded voxel references an unknown surface.");
    const baseVertex = emittedFaceCount * 4;
    for (let cornerIndex = 0; cornerIndex < corners.length; cornerIndex += 1) {
      const position = corners[cornerIndex]!;
      for (let axis = 0; axis < 3; axis += 1) {
        positions[(baseVertex + cornerIndex) * 3 + axis] = position[axis]!;
        normals[(baseVertex + cornerIndex) * 3 + axis] = normal[axis]!;
      }
      for (let channel = 0; channel < 4; channel += 1) {
        colors[(baseVertex + cornerIndex) * 4 + channel] = surface.baseColor[channel]!;
      }
      surfaceIndices[baseVertex + cornerIndex] = surface.surfaceIndex;
    }
    indices.set([baseVertex, baseVertex + 1, baseVertex + 2, baseVertex, baseVertex + 2, baseVertex + 3], emittedFaceCount * 6);
    emittedFaceCount += 1;
  };
  if (merged) {
    for (const quad of merged) emit(quad.corners, quad.normal, quad.surfaceIndex);
  } else {
    for (const voxel of decoded.voxels) {
      for (const face of FACE_DEFINITIONS) {
        if (occupied.has(key(
          voxel.grid[0] + face.delta[0],
          voxel.grid[1] + face.delta[1],
          voxel.grid[2] + face.delta[2],
        ))) continue;
        emit([
          corner(voxel.centre, face.normal, face.u, face.v, -1, -1, half),
          corner(voxel.centre, face.normal, face.u, face.v, 1, -1, half),
          corner(voxel.centre, face.normal, face.u, face.v, 1, 1, half),
          corner(voxel.centre, face.normal, face.u, face.v, -1, 1, half),
        ], face.normal, voxel.surfaceIndex);
      }
    }
  }
  if (emittedFaceCount !== outputFaceCount) throw new Error("PVOX-derived surface cache face closure is inconsistent.");
  const mutableMinimum = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const mutableMaximum = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const voxel of decoded.voxels) {
    for (let axis = 0; axis < 3; axis += 1) {
      mutableMinimum[axis] = Math.min(mutableMinimum[axis]!, voxel.centre[axis]! - half);
      mutableMaximum[axis] = Math.max(mutableMaximum[axis]!, voxel.centre[axis]! + half);
    }
  }
  const minimum: Vec3 = [mutableMinimum[0]!, mutableMinimum[1]!, mutableMinimum[2]!];
  const maximum: Vec3 = [mutableMaximum[0]!, mutableMaximum[1]!, mutableMaximum[2]!];
  return Object.freeze({
    representation: "pvox-derived-surface-cache",
    sourceArtifactSha256: decoded.artifactSha256,
    positions,
    normals,
    colors,
    surfaceIndices,
    indices,
    triangleCount: indices.length / 3,
    bounds: Object.freeze({ minimum: Object.freeze(minimum), maximum: Object.freeze(maximum) }),
  });
}
