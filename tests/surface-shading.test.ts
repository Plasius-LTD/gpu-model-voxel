import { compilePvoxStaticShellV1,createPvoxSurfaceMeshV1,validatePvoxV1,createPvoxShadingNormalsV1,type PvoxDecodedV1,type PvoxSurfaceMeshV1,type Vec3 } from "../src/index.js";
import { cubeCompilerInput } from "./fixtures.js";
const front:Vec3=[Math.SQRT1_2,Math.SQRT1_2,0];
describe("opt-in PVOX render-only normal shading",()=>{
  it("keeps geometry, colors and flat/alpha/ambiguous evidence unchanged; only coherent outward normals change",async()=>{
    const c=await compilePvoxStaticShellV1(cubeCompilerInput(),{longestAxisCells:8}),d=await validatePvoxV1(c.bytes);
    const controlled:PvoxDecodedV1={...d,voxels:d.voxels.map(v=>({...v,normal:front}))};
    const mesh=createPvoxSurfaceMeshV1(controlled);
    const args={mode:"source" as const,compilationEvidence:c.evidence};
    const original=mesh.normals.slice(),positions=mesh.positions.slice(),indices=mesh.indices.slice(),colors=mesh.colors.slice();
    const shaded=createPvoxShadingNormalsV1(controlled,mesh,args);
    expect(shaded).not.toEqual(original);
    expect(createPvoxShadingNormalsV1(controlled,mesh,args)).toEqual(shaded);
    expect(createPvoxShadingNormalsV1(controlled,mesh)).toEqual(original);
    expect(createPvoxShadingNormalsV1(controlled,mesh,{mode:"source"})).toEqual(original);
    expect(createPvoxShadingNormalsV1(controlled,mesh,{...args,compilationEvidence:{...c.evidence,artifactSha256:"0".repeat(64)}})).toEqual(original);
    expect(createPvoxShadingNormalsV1(controlled,mesh,{...args,compilationEvidence:{...c.evidence,fidelityWarnings:["normal-cancellation-fallback-voxels:1"]}})).toEqual(original);
    expect(createPvoxShadingNormalsV1({...controlled,surfaces:[{...d.surfaces[0]!,baseColor:[.4,.3,.2,.5]}]},mesh,args)).toEqual(original);
    expect(createPvoxShadingNormalsV1(controlled,mesh,{...args,strength:0})).toEqual(original);
    for(let i=0;i<original.length;i+=3){
      const n=Array.from(shaded.subarray(i,i+3)),g=Array.from(original.subarray(i,i+3));expect(Math.hypot(...n)).toBeCloseTo(1);
      expect(n.reduce((sum,x,j)=>sum+x*g[j]!,0)).toBeGreaterThan(0);
      if(g[0]===-1||g[1]===-1)expect(n).toEqual(g);
    }
    expect(mesh.normals).toEqual(original);expect(mesh.positions).toEqual(positions);expect(mesh.indices).toEqual(indices);expect(mesh.colors).toEqual(colors);
    expect(()=>createPvoxShadingNormalsV1(controlled,mesh,{...args,strength:2})).toThrow();
    expect(()=>createPvoxShadingNormalsV1(controlled,{...mesh,sourceArtifactSha256:"0".repeat(64)},args)).toThrow();
    expect(()=>createPvoxShadingNormalsV1(controlled,{...mesh,indices:new Uint32Array([0,1,0,0,2,3])},args)).toThrow();
  });
  it("supports a same-material merged grid rectangle and rejects adjacent material and sharp crease influence",async()=>{
    const c=await compilePvoxStaticShellV1(cubeCompilerInput(),{longestAxisCells:8}),d=await validatePvoxV1(c.bytes);
    const cell=d.cellSizeMetres,o=d.origin;
    const voxels=[[0,0,0],[1,0,0]] as const;
    const controlled:PvoxDecodedV1={...d,voxels:voxels.map(grid=>({...d.voxels[0]!,grid,centre:grid.map((n,i)=>o[i]!+(n+.5)*cell) as unknown as Vec3,normal:front}))};
    const base=createPvoxSurfaceMeshV1(controlled);
    // A top-facing exact two-cell rectangle. The quad order matches the
    // derived-cache convention (+Y uses Z then X axes).
    const q=[[0,1,0],[0,1,1],[2,1,1],[2,1,0]].flatMap(v=>v.map((n,i)=>o[i]!+n*cell));
    const rect:PvoxSurfaceMeshV1={...base,positions:Float32Array.from(q),normals:Float32Array.from([0,1,0,0,1,0,0,1,0,0,1,0]),colors:Float32Array.from(Array.from({length:4},()=>d.surfaces[0]!.baseColor).flat()),surfaceIndices:new Uint32Array(4),indices:new Uint32Array([0,1,2,0,2,3]),triangleCount:2};
    const args={mode:"source" as const,compilationEvidence:c.evidence};
    expect(createPvoxShadingNormalsV1(controlled,rect,args)).not.toEqual(rect.normals);
    const split={...controlled,surfaces:[d.surfaces[0]!,{...d.surfaces[0]!,surfaceIndex:1}],voxels:[controlled.voxels[0]!,{...controlled.voxels[1]!,surfaceIndex:1,normal:[0,1,0] as Vec3}]};
    const splitMesh=createPvoxSurfaceMeshV1(split),smooth=createPvoxShadingNormalsV1(split,splitMesh,args);
    const selective=createPvoxShadingNormalsV1(split,splitMesh,{...args,surfaceSettings:[{surfaceIndex:0,strength:1,creaseDegrees:60}]});
    for(let i=0;i<splitMesh.surfaceIndices.length;i++)if(splitMesh.surfaceIndices[i]===1)expect(Array.from(selective.subarray(i*3,i*3+3))).toEqual(Array.from(splitMesh.normals.subarray(i*3,i*3+3)));
    expect(selective).not.toEqual(splitMesh.normals);
    expect(()=>createPvoxShadingNormalsV1(split,splitMesh,{...args,surfaceSettings:[{surfaceIndex:0},{surfaceIndex:0}]})).toThrow();
    const changed={...split,voxels:[split.voxels[0]!,{...split.voxels[1]!,normal:[-1,0,0] as Vec3}]};
    const smooth2=createPvoxShadingNormalsV1(changed,splitMesh,args);
    for(let i=0;i<splitMesh.surfaceIndices.length;i++)if(splitMesh.surfaceIndices[i]===0)expect(Array.from(smooth.subarray(i*3,i*3+3))).toEqual(Array.from(smooth2.subarray(i*3,i*3+3)));
    const hard={...controlled,voxels:[controlled.voxels[0]!,{...controlled.voxels[1]!,normal:[0,1,0] as Vec3}]};
    const hardShaded=createPvoxShadingNormalsV1(hard,base,{...args,creaseDegrees:35});
    const broadShaded=createPvoxShadingNormalsV1(hard,base,{...args,creaseDegrees:90});
    expect(hardShaded).not.toEqual(broadShaded);
    expect(()=>createPvoxShadingNormalsV1(split,rect,args)).toThrow(/material|voxel/u);
  });
});
