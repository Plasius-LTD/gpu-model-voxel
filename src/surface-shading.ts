import type { PvoxCompilationEvidenceV1, PvoxDecodedV1, PvoxDecodedVoxelV1, PvoxSurfaceMeshV1, Vec3 } from "./types.js";
import { PVOX_STATIC_PREVIEW_LIMITS_V1 } from "./voxelize.js";

export interface PvoxSurfaceShadingSettingV1 {
  readonly surfaceIndex:number;
  readonly strength?:number;
  readonly creaseDegrees?:number;
}
export interface PvoxShadingNormalOptionsV1 {
  /** Flat is the default; source is explicit and should be curated per opaque asset. */
  readonly mode?: "flat" | "source";
  readonly strength?: number;
  readonly creaseDegrees?: number;
  /** If supplied, only these exact palette indices may be smoothed. */
  readonly surfaceSettings?: readonly PvoxSurfaceShadingSettingV1[];
  /** Verified compiler evidence for the exact decoded artifact; absent/ambiguous retains flat. */
  readonly compilationEvidence?: Pick<PvoxCompilationEvidenceV1,"artifactSha256"|"fidelityWarnings">;
}
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function unit(a:Vec3):Vec3{
  const l=Math.hypot(...a);
  if(!Number.isFinite(l)||l<=1e-12)throw new RangeError("Invalid PVOX source normal");
  return [a[0]/l,a[1]/l,a[2]/l];
}
function check(ok:boolean):asserts ok {if(!ok)throw new RangeError("Invalid PVOX shading geometry, material or budget");}
function v3(array:Float32Array,index:number):Vec3{return [array[index*3]!,array[index*3+1]!,array[index*3+2]!];}
function key(p:readonly number[]){return p.join(":");}

/**
 * Separate visual normals for the exact validated derived surface cache. Does
 * not mutate geometry normals or any artifact, topology, palette, bounds or
 * collision data. Opaque only; renderer-assigned blend/transmission and
 * ambiguous source evidence must remain flat.
 */
export function createPvoxShadingNormalsV1(decoded:PvoxDecodedV1,mesh:PvoxSurfaceMeshV1,options:PvoxShadingNormalOptionsV1={}):Float32Array{
  const mode=options.mode??"flat",strength=options.strength??0.82,crease=options.creaseDegrees??35;
  const vertexCount=mesh.positions.length/3;
  check((mode==="flat"||mode==="source")&&Number.isFinite(strength)&&strength>=0&&strength<=1
    &&Number.isFinite(crease)&&crease>=0&&crease<=90
    &&mesh.representation==="pvox-derived-surface-cache"&&mesh.sourceArtifactSha256===decoded.artifactSha256
    &&mesh.positions instanceof Float32Array&&mesh.normals instanceof Float32Array&&mesh.indices instanceof Uint32Array
    &&mesh.colors instanceof Float32Array&&mesh.surfaceIndices instanceof Uint32Array
    &&vertexCount>0&&vertexCount%4===0&&vertexCount<=8_000_000
    &&mesh.normals.length===mesh.positions.length&&mesh.colors.length===vertexCount*4
    &&mesh.surfaceIndices.length===vertexCount&&mesh.indices.length===vertexCount*1.5
    &&mesh.triangleCount===mesh.indices.length/3);
  const overrides=new Map<number,{strength:number;crease:number}>();
  if(options.surfaceSettings!==undefined){
    check(Array.isArray(options.surfaceSettings)&&options.surfaceSettings.length<=decoded.surfaces.length);
    for(const setting of options.surfaceSettings){
      const amount=setting.strength??strength,angle=setting.creaseDegrees??crease;
      check(Number.isSafeInteger(setting.surfaceIndex)&&setting.surfaceIndex>=0&&setting.surfaceIndex<decoded.surfaces.length
        &&!overrides.has(setting.surfaceIndex)&&Number.isFinite(amount)&&amount>=0&&amount<=1&&Number.isFinite(angle)&&angle>=0&&angle<=90);
      overrides.set(setting.surfaceIndex,{strength:amount,crease:angle});
    }
  }
  const out=mesh.normals.slice();
  const evidence=options.compilationEvidence;
  if(mode==="flat"||(options.surfaceSettings===undefined&&strength===0)||!evidence||evidence.artifactSha256!==decoded.artifactSha256
    ||!Array.isArray(evidence.fidelityWarnings)
    ||evidence.fidelityWarnings.some(w=>typeof w!=="string"||w.startsWith("normal-cancellation-fallback-voxels:"))
    ||decoded.surfaces.some(s=>s.baseColor[3]!==1))return out;
  check(Number.isFinite(decoded.cellSizeMetres)&&decoded.cellSizeMetres>0&&decoded.origin.every(Number.isFinite)
    &&decoded.gridDimensions.length===3&&decoded.gridDimensions.every(d=>Number.isSafeInteger(d)&&d>=1&&d<=PVOX_STATIC_PREVIEW_LIMITS_V1.maximumLongestAxisCells)
    &&decoded.voxels.length<=PVOX_STATIC_PREVIEW_LIMITS_V1.absoluteMaximumOccupiedVoxels);
  const occurrences=new Map<string,PvoxDecodedVoxelV1>();
  for(const v of decoded.voxels){
    check(v.grid.length===3&&v.grid.every((n,i)=>Number.isSafeInteger(n)&&n>=0&&n<decoded.gridDimensions[i]!)
      &&Number.isSafeInteger(v.surfaceIndex)&&v.surfaceIndex>=0&&v.surfaceIndex<decoded.surfaces.length
      &&v.normal.length===3);
    unit(v.normal);
    const k=key(v.grid);check(!occurrences.has(k));occurrences.set(k,v);
  }
  let covered=0;
  for(let base=0;base<vertexCount;base+=4){
    const offset=base/4*6,expected=[base,base+1,base+2,base,base+2,base+3];
    check(expected.every((v,i)=>mesh.indices[offset+i]===v));
    const geom=v3(mesh.normals,base),axis=geom.findIndex(x=>x!==0),surface=mesh.surfaceIndices[base]!;
    check(axis>=0&&Math.abs(geom[axis]!)===1&&geom.filter(Boolean).length===1&&surface<decoded.surfaces.length);
    const uv=[0,1,2].filter(k=>k!==axis);
    const corners=Array.from({length:4},(_,i)=>{
      check(mesh.surfaceIndices[base+i]===surface&&v3(mesh.normals,base+i).every((n,k)=>n===geom[k]));
      return v3(mesh.positions,base+i).map((x,k)=>{
        const c=(x-decoded.origin[k]!)/decoded.cellSizeMetres;
        check(Number.isFinite(c)&&Math.abs(c-Math.round(c))<=1e-3&&Math.round(c)>=0&&Math.round(c)<=decoded.gridDimensions[k]!);
        return Math.round(c);
      });
    });
    const mins=[0,1,2].map(k=>Math.min(...corners.map(c=>c[k]!))),maxs=[0,1,2].map(k=>Math.max(...corners.map(c=>c[k]!)));
    const [u,v]=uv as [number,number];
    check(mins[axis]===maxs[axis]&&mins[u]!<maxs[u]!&&mins[v]!<maxs[v]!
      &&new Set(corners.map(key)).size===4&&corners.every(c=>uv.every(k=>c[k]===mins[k]||c[k]===maxs[k])));
    const facePlane=mins[axis]!,ownerPlane=facePlane-(geom[axis]!>0?1:0);
    // Verify every unit cell of a rectangle, not just its corners. Enforce the
    // same absolute unit-face cap as the derived-cache admission maximum.
    for(let i=mins[u]!;i<maxs[u]!;i++)for(let j=mins[v]!;j<maxs[v]!;j++){
      covered+=1;check(covered<=2_000_000);
      const g=[0,0,0];g[axis]=ownerPlane;g[u]=i;g[v]=j;
      const owner=occurrences.get(key(g));g[axis]+=geom[axis]!;
      check(owner?.surfaceIndex===surface&&!occurrences.has(key(g)));
    }
    const settings=options.surfaceSettings===undefined?{strength,crease}:overrides.get(surface);
    if(!settings||settings.strength===0)continue;
    const threshold=Math.cos(settings.crease*Math.PI/180);
    for(let i=0;i<4;i++){
      const corner=corners[i]!,g=corner.slice();g[axis]=ownerPlane;
      for(const k of uv)g[k]=Math.max(mins[k]!,Math.min(maxs[k]!-1,g[k]!));
      const owner=occurrences.get(key(g));check(owner?.surfaceIndex===surface);
      const own=unit(owner!.normal);
      if(dot(own,geom)<.05)continue;
      const sum=[0,0,0];
      for(let dx=-1;dx<=0;dx++)for(let dy=-1;dy<=0;dy++)for(let dz=-1;dz<=0;dz++){
        const other=occurrences.get(key([corner[0]!+dx,corner[1]!+dy,corner[2]!+dz]));
        if(other?.surfaceIndex!==surface)continue;
        const n=unit(other.normal);
        if(dot(n,own)<threshold||dot(n,geom)<.05)continue;
        for(let k=0;k<3;k++)sum[k]=sum[k]!+n[k]!;
      }
      const n=Math.hypot(...sum)>1e-12?unit(sum as unknown as Vec3):own;
      const blended=unit([n[0]*settings.strength+geom[0]*(1-settings.strength),n[1]*settings.strength+geom[1]*(1-settings.strength),n[2]*settings.strength+geom[2]*(1-settings.strength)]);
      out.set(blended,(base+i)*3);
    }
  }
  return out;
}
