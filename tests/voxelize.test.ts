import {
  PVOX_STATIC_COMPILER_INPUT_PROFILE_VERSION_V1,
  triangleIntersectsBox,
  voxelizeStaticShellV1,
} from "../src/index.js";
import { cubeCompilerInput } from "./fixtures.js";

describe("static shell voxelisation", () => {
  it("uses a conservative triangle/AABB SAT test", () => {
    const triangle = [[-0.25, 0, -0.25], [0.25, 0, -0.25], [0, 0, 0.25]] as const;
    expect(triangleIntersectsBox(triangle, [0, 0, 0], [0.5, 0.5, 0.5])).toBe(true);
    expect(triangleIntersectsBox(triangle, [4, 4, 4], [0.5, 0.5, 0.5])).toBe(false);
  });

  it("creates Morton-ordered bounded shell bricks", () => {
    const result = voxelizeStaticShellV1(cubeCompilerInput(), { longestAxisCells: 8 });
    expect(result.triangleCount).toBe(12);
    expect(result.gridDimensions).toEqual([8, 8, 8]);
    expect(result.voxels.length).toBeGreaterThan(100);
    expect(result.voxels.length).toBeLessThanOrEqual(512);
    expect(result.bricks).toHaveLength(1);
    expect(result.bricks[0]!.samples.length).toBe(result.voxels.length);
    expect(result.fidelityWarnings).toContain("lod0-only");
    expect(result.profileVersion).toBe(PVOX_STATIC_COMPILER_INPUT_PROFILE_VERSION_V1);
  });

  it.each([
    ["disabled runtime profile", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1(input, { runtimeProfileId: "world-editable-v1" as never })],
    ["unverified compiler profile", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1({ ...input, profileVersion: "plasius.gpu-model-static-demo/2" } as never)],
    ["bad source digest", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1({ ...input, sourceEvidence: { ...input.sourceEvidence, sourceContentHash: "bad" } })],
    ["wrong basis", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1({ ...input, coordinateSystem: { ...input.coordinateSystem, forwardAxis: "+z" as never } })],
    ["wrong bounds", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1({ ...input, bounds: { min: [-2, 0, -0.5], max: input.bounds.max } })],
    ["unknown material", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1({ ...input, worldTriangles: [{ ...input.worldTriangles[0]!, materialIndex: 8 }] })],
    ["cell-test budget", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1(input, { longestAxisCells: 64, maximumTriangleCellTests: 1 })],
    ["occupied budget", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1(input, { longestAxisCells: 8, maximumOccupiedVoxels: 1 })],
    ["occupied option above 64 cubed", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1(input, { maximumOccupiedVoxels: 262_145 })],
    ["degenerate triangle", (input: ReturnType<typeof cubeCompilerInput>) => voxelizeStaticShellV1({ ...input, worldTriangles: [{ ...input.worldTriangles[0]!, positions: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] }] })],
  ])("fails closed for %s", (_name, invoke) => {
    expect(() => invoke(cubeCompilerInput())).toThrow();
  });
});

describe("opposed contributing normals", () => {
  it("keeps a real canonical contributing normal for valid opposite faces, without changing occupancy or material", () => {
    const input=cubeCompilerInput();
    const opposite=input.worldTriangles.map(t=>({...t,positions:[t.positions[0],t.positions[2],t.positions[1]] as typeof t.positions,normals:t.normals.map(n=>n.map(v=>-v)) as unknown as typeof t.normals}));
    const doubled={...input,worldTriangles:[...input.worldTriangles,...opposite]};
    const baseline=voxelizeStaticShellV1(input,{longestAxisCells:8});
    const result=voxelizeStaticShellV1(doubled,{longestAxisCells:8});
    expect(result.voxels.map(v=>[v.x,v.y,v.z,v.surfaceIndex])).toEqual(baseline.voxels.map(v=>[v.x,v.y,v.z,v.surfaceIndex]));
    expect(result.fidelityWarnings).toContain("normal-cancellation-fallback-voxels:"+result.voxels.length);
    for(const v of result.voxels) {
      expect(Math.hypot(...v.normal)).toBeCloseTo(1);
      expect(input.worldTriangles.some(t=>triangleIntersectsBox(t.positions,[result.origin[0]+(v.x+.5)*result.cellSizeMetres,result.origin[1]+(v.y+.5)*result.cellSizeMetres,result.origin[2]+(v.z+.5)*result.cellSizeMetres],Array(3).fill(result.cellSizeMetres/2) as [number,number,number])&&
        Math.abs(v.normal.reduce((sum,x,i)=>sum+x*t.normals[0][i]!,0))===1)).toBe(true);
    }
    expect(voxelizeStaticShellV1({...doubled,worldTriangles:[...doubled.worldTriangles].reverse()},{longestAxisCells:8})).toEqual(result);
    expect(()=>voxelizeStaticShellV1(doubled,{longestAxisCells:8,maximumOccupiedVoxels:1})).toThrow();
  });
});
