import {
  compilePvoxStaticShellV1, createPvoxSurfaceMeshV1, validatePvoxV1,
  type PvoxDecodedV1, type PvoxSurfaceMeshV1, type Vec3,
} from "../src/index.js";
import { cubeCompilerInput } from "./fixtures.js";

/** Independently reconstruct oriented material-labelled unit faces from emitted arrays. */
function coverage(mesh: PvoxSurfaceMeshV1, d: PvoxDecodedV1): Set<string> {
  const out = new Set<string>();
  if (mesh.indices.length % 6 !== 0) throw Error("Incomplete quad");
  for (let i = 0; i < mesh.indices.length; i += 6) {
    const indices = Array.from(mesh.indices.subarray(i, i + 6));
    const p = indices.map((index) => Array.from(mesh.positions.subarray(index * 3, index * 3 + 3)).map((v, a) => {
      const coordinate = (v - d.origin[a]!) / d.cellSizeMetres;
      if (Math.abs(coordinate - Math.round(coordinate)) > 1e-4) throw Error("Off grid");
      return Math.round(coordinate);
    }));
    const normal = Array.from(mesh.normals.subarray(indices[0]! * 3, indices[0]! * 3 + 3));
    const a = normal.findIndex((x) => x !== 0);
    if (a < 0 || Math.abs(normal[a]!) !== 1 || normal.filter(Boolean).length !== 1) throw Error("Invalid normal");
    const [u, v] = [0, 1, 2].filter((axis) => axis !== a) as [number, number];
    if (!p.every((q) => q[a] === p[0]![a])) throw Error("Non planar");
    const material = mesh.surfaceIndices[indices[0]!]!;
    for (const index of indices) {
      if (mesh.surfaceIndices[index] !== material || mesh.normals.subarray(index * 3, index * 3 + 3).some((x,j) => x !== normal[j])
        || mesh.colors.subarray(index * 4, index * 4 + 4).some((x,j) => x !== Math.fround(d.surfaces[material]!.baseColor[j]!))) throw Error("Mixed surface");
    }
    const left = Math.min(...p.map((q) => q[u]!)), right = Math.max(...p.map((q) => q[u]!));
    const bottom = Math.min(...p.map((q) => q[v]!)), top = Math.max(...p.map((q) => q[v]!));
    if (left === right || bottom === top || new Set(p.map((q) => q.join(","))).size !== 4) throw Error("Degenerate");
    for (const start of [0, 3]) {
      const [b,c,e] = p.slice(start, start + 3) as [number[],number[],number[]];
      const winding = ((c[u]! - b[u]!) * (e[v]! - b[v]!) - (c[v]! - b[v]!) * (e[u]! - b[u]!)) * (a === 1 ? -1 : 1);
      if (Math.sign(winding) !== normal[a] || Math.abs(winding) !== (right-left)*(top-bottom)) throw Error("Invalid winding");
    }
    for (let x = left; x < right; x++) for (let y = bottom; y < top; y++) {
      const key = [a, normal[a], p[0]![a], x, y, material].join(",");
      if (out.has(key)) throw Error("Duplicate unit face");
      out.add(key);
    }
  }
  return out;
}

describe("optional greedy surface mesh", () => {
  it("preserves every oriented unit face, material seam, bounds, winding and the original budget", async () => {
    const compiled = await compilePvoxStaticShellV1(cubeCompilerInput(), { longestAxisCells: 8 });
    const decoded = await validatePvoxV1(compiled.bytes);
    const palette = [decoded.surfaces[0]!, {...decoded.surfaces[0]!, surfaceIndex: 1}];
    // Same color but distinct material ID; an L shape plus separated voxel and face-plane junction.
    const grid = [[0,0,0],[1,0,0],[2,0,0],[0,1,0],[1,1,0],[0,0,1],[3,3,3]] as const;
    const d: PvoxDecodedV1 = {...decoded, surfaces: palette, voxels: grid.map((g, i) => ({ ...decoded.voxels[0]!, grid:g, centre:g.map((x,a)=>decoded.origin[a]!+(x+.5)*decoded.cellSizeMetres) as unknown as Vec3, surfaceIndex:i===2?1:0 }))};
    const baseline = createPvoxSurfaceMeshV1(d);
    const greedy = createPvoxSurfaceMeshV1(d, { faceMerging: "greedy" });
    expect(greedy.indices.length).toBeLessThan(baseline.indices.length);
    expect(coverage(greedy, d)).toEqual(coverage(baseline, d));
    expect(greedy.bounds).toEqual(baseline.bounds);
    expect(greedy.sourceArtifactSha256).toEqual(baseline.sourceArtifactSha256);
    expect(createPvoxSurfaceMeshV1(d, {faceMerging:"none"})).toEqual(baseline);
    expect(createPvoxSurfaceMeshV1({...d, voxels:[...d.voxels].reverse()}, {faceMerging:"greedy"})).toEqual(greedy);
    expect(() => createPvoxSurfaceMeshV1(d,{faceMerging:"greedy",maximumFaces:baseline.indices.length/6-1})).toThrow(/face budget/u);
    expect(() => createPvoxSurfaceMeshV1(d,{faceMerging:"greedy",maximumFaces:baseline.indices.length/6})).not.toThrow();
    expect(coverage({...greedy,indices:greedy.indices.slice(6)},d)).not.toEqual(coverage(baseline,d));
    const material = greedy.surfaceIndices.slice(); const changed = greedy.indices[0]!;
    material[changed] = 1 - material[changed]!;
    expect(() => coverage({...greedy,surfaceIndices:material},d)).toThrow(/Mixed surface/u);
    const backwards=greedy.indices.slice(); [backwards[0],backwards[1]]=[backwards[1]!,backwards[0]!];
    expect(() => coverage({...greedy,indices:backwards},d)).toThrow(/winding/u);
    const duplicate=Uint32Array.from([...greedy.indices,...greedy.indices.subarray(0,6)]);
    expect(() => coverage({...greedy,indices:duplicate},d)).toThrow(/Duplicate/u);
    expect(await validatePvoxV1(compiled.bytes)).toEqual(decoded);
    expect(() => createPvoxSurfaceMeshV1(d, {faceMerging: "unsupported" as never})).toThrow(/faceMerging/u);
    const translucent = {...d,surfaces:[{...palette[0]!,baseColor:[.2,.4,.8,.5] as const},palette[1]!]};
    // Per-triangle alpha sorting is not invariant under merging. Keep exact
    // legacy triangles whenever any palette material is potentially blended.
    expect(createPvoxSurfaceMeshV1(translucent,{faceMerging:"greedy"})).toEqual(createPvoxSurfaceMeshV1(translucent));
    const originalShell = createPvoxSurfaceMeshV1(decoded);
    const mergedShell = createPvoxSurfaceMeshV1(decoded, {faceMerging: "greedy"});
    expect(coverage(mergedShell, decoded)).toEqual(coverage(originalShell, decoded));
    expect(mergedShell.indices.length).toBeLessThan(originalShell.indices.length);
    const invalid = {...d, voxels:[d.voxels[0]!,d.voxels[0]!]};
    expect(() => createPvoxSurfaceMeshV1(invalid, {faceMerging:"greedy"})).toThrow(/duplicate voxel/u);
  });
});
