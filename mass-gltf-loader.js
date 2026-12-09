'use strict';

// First-party classic-script glTF 2.0 binary (.glb) parser & Three.js loader.
// Keeps core Three.js r128 dependency footprint self-contained without ES modules.
function parseGlbBuffer(arrayBuffer){
  const buffer=arrayBuffer instanceof ArrayBuffer?arrayBuffer:arrayBuffer.buffer.slice(arrayBuffer.byteOffset,arrayBuffer.byteOffset+arrayBuffer.byteLength);
  if(buffer.byteLength<12)throw new Error('GLB file is too small.');
  const view=new DataView(buffer);
  const magic=view.getUint32(0,true);
  const version=view.getUint32(4,true);
  const totalLength=view.getUint32(8,true);
  if(magic!==0x46546C67)throw new Error('Not a binary glTF (.glb) file.');
  if(version!==2)throw new Error('Unsupported glTF version: '+version);

  let offset=12;
  let json=null;
  let bin=new Uint8Array(0);
  const decoder=new TextDecoder('utf-8');
  while(offset+8<=Math.min(buffer.byteLength,totalLength)){
    const chunkLen=view.getUint32(offset,true);
    const chunkType=view.getUint32(offset+4,true);
    const start=offset+8;
    const end=Math.min(buffer.byteLength,start+chunkLen);
    if(chunkType===0x4E4F534A){
      json=JSON.parse(decoder.decode(new Uint8Array(buffer,start,end-start)));
    }else if(chunkType===0x004E4942){
      bin=new Uint8Array(buffer,start,end-start);
    }
    offset+=8+chunkLen;
  }
  if(!json)throw new Error('Missing glTF JSON chunk.');

  const COMP_ARRAYS={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
  const TYPE_SIZES={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};

  function getAccessor(index){
    const acc=json.accessors?.[index];
    if(!acc)return null;
    const bv=json.bufferViews?.[acc.bufferView];
    if(!bv)return null;
    const Ctor=COMP_ARRAYS[acc.componentType];
    const comps=TYPE_SIZES[acc.type];
    if(!Ctor||!comps)throw new Error('Unsupported accessor format: '+acc.componentType+'/'+acc.type);
    const count=acc.count;
    const byteOffset=bin.byteOffset+(bv.byteOffset||0)+(acc.byteOffset||0);
    const elemBytes=Ctor.BYTES_PER_ELEMENT*comps;
    const stride=bv.byteStride||0;
    if(!stride||stride===elemBytes){
      if(byteOffset%Ctor.BYTES_PER_ELEMENT===0){
        return new Ctor(bin.buffer,byteOffset,count*comps);
      }
      const copy=bin.buffer.slice(byteOffset,byteOffset+count*elemBytes);
      return new Ctor(copy);
    }
    const out=new Ctor(count*comps);
    const dv=new DataView(bin.buffer);
    const getter={
      5120:o=>dv.getInt8(o),
      5121:o=>dv.getUint8(o),
      5122:o=>dv.getInt16(o,true),
      5123:o=>dv.getUint16(o,true),
      5125:o=>dv.getUint32(o,true),
      5126:o=>dv.getFloat32(o,true)
    }[acc.componentType];
    for(let i=0;i<count;i++){
      const row=byteOffset+i*stride;
      for(let c=0;c<comps;c++)out[i*comps+c]=getter(row+c*Ctor.BYTES_PER_ELEMENT);
    }
    return out;
  }

  return {json,bin,getAccessor};
}

class ChurchGltfLoader{
  load(url,onLoad,onProgress,onError){
    fetch(url).then(res=>{
      if(!res.ok)throw new Error('HTTP '+res.status+' fetching '+url);
      return res.arrayBuffer();
    }).then(buf=>this.parse(buf,url,onLoad,onError)).catch(err=>{
      if(onError)onError(err);
    });
  }

  parse(arrayBuffer,path,onLoad,onError){
    try{
      const parsed=parseGlbBuffer(arrayBuffer);
      const {json,bin,getAccessor}=parsed;
      const textureCache=new Map();

      const loadTexture=(texIndex,isSRGB=true)=>{
        if(texIndex==null)return null;
        const cacheKey=texIndex+':'+(isSRGB?1:0);
        if(textureCache.has(cacheKey))return textureCache.get(cacheKey);
        const texDef=json.textures?.[texIndex];
        const imgDef=texDef&&json.images?.[texDef.source];
        if(!imgDef||imgDef.bufferView==null)return null;
        const bv=json.bufferViews[imgDef.bufferView];
        const bytes=bin.subarray(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength);
        const blob=new Blob([bytes],{type:imgDef.mimeType||'image/png'});
        const url=URL.createObjectURL(blob);
        const img=new Image();
        const tex=new THREE.Texture(img);
        tex.flipY=false;
        tex.wrapS=THREE.RepeatWrapping;
        tex.wrapT=THREE.RepeatWrapping;
        tex.encoding=isSRGB?THREE.sRGBEncoding:THREE.LinearEncoding;
        img.onload=()=>{tex.needsUpdate=true;URL.revokeObjectURL(url);};
        img.onerror=()=>URL.revokeObjectURL(url);
        img.src=url;
        textureCache.set(cacheKey,tex);
        return tex;
      };

      const builtMaterials=(json.materials||[]).map((m,i)=>{
        const pbr=m.pbrMetallicRoughness||{};
        const bcf=pbr.baseColorFactor||[0.82,0.8,0.75,1];
        const mat=new THREE.MeshStandardMaterial({
          roughness:pbr.roughnessFactor!==undefined?pbr.roughnessFactor:0.75,
          metalness:pbr.metallicFactor!==undefined?pbr.metallicFactor:0.0,
          side:m.doubleSided?THREE.DoubleSide:THREE.FrontSide
        });
        // glTF baseColorFactor is linear RGB; Three.js r128 material.color stores linear RGB when sRGBEncoding is active.
        mat.color.setRGB(bcf[0],bcf[1],bcf[2]);
        if(bcf[3]<0.999||m.alphaMode==='BLEND'){
          mat.transparent=true;
          mat.opacity=bcf[3];
          mat.depthWrite=false;
        }
        if(pbr.baseColorTexture){
          const tex=loadTexture(pbr.baseColorTexture.index,true);
          if(tex)mat.map=tex;
        }
        if(m.normalTexture){
          const ntex=loadTexture(m.normalTexture.index,false);
          if(ntex){
            mat.normalMap=ntex;
            const sc=m.normalTexture.scale!==undefined?m.normalTexture.scale:1;
            mat.normalScale=new THREE.Vector2(sc,sc);
          }
        }
        if(Array.isArray(m.emissiveFactor)){
          mat.emissive.setRGB(m.emissiveFactor[0],m.emissiveFactor[1],m.emissiveFactor[2]);
        }
        mat.name=m.name||('Mat_'+i);
        return mat;
      });
      const fallbackMat=new THREE.MeshStandardMaterial({color:'#cfc8b8',roughness:0.78});

      const buildPrimitive=(prim,nodeName)=>{
        const geom=new THREE.BufferGeometry();
        const attrs=prim.attributes||{};
        const pos=getAccessor(attrs.POSITION);
        if(!pos)return null;
        geom.setAttribute('position',new THREE.BufferAttribute(new Float32Array(pos),3));
        if(attrs.NORMAL!==undefined){
          const nrm=getAccessor(attrs.NORMAL);
          if(nrm)geom.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(nrm),3));
        }else{
          geom.computeVertexNormals();
        }
        if(attrs.TEXCOORD_0!==undefined){
          const uv=getAccessor(attrs.TEXCOORD_0);
          if(uv)geom.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(uv),2));
        }
        if(prim.indices!==undefined){
          const idx=getAccessor(prim.indices);
          if(idx){
            const Arr=idx instanceof Uint32Array?Uint32Array:Uint16Array;
            geom.setIndex(new THREE.BufferAttribute(new Arr(idx),1));
          }
        }
        const mat=(prim.material!==undefined&&builtMaterials[prim.material])||fallbackMat;
        const mesh=new THREE.Mesh(geom,mat);
        mesh.name=nodeName||'';
        mesh.userData.gltfMaterial=mat.name;
        mesh.castShadow=!mat.transparent;
        mesh.receiveShadow=true;
        return mesh;
      };

      const buildNode=nodeIndex=>{
        const def=json.nodes?.[nodeIndex];
        if(!def)return new THREE.Group();
        const hasChildren=Array.isArray(def.children)&&def.children.length>0;
        const meshDef=def.mesh!==undefined?json.meshes?.[def.mesh]:null;
        let obj;
        if(meshDef&&meshDef.primitives?.length===1&&!hasChildren){
          obj=buildPrimitive(meshDef.primitives[0],def.name)||new THREE.Group();
        }else{
          obj=new THREE.Group();
          if(meshDef){
            for(const prim of meshDef.primitives||[]){
              const m=buildPrimitive(prim,def.name);
              if(m)obj.add(m);
            }
          }
          for(const childIdx of def.children||[]){
            obj.add(buildNode(childIdx));
          }
        }
        obj.name=def.name||'';
        if(Array.isArray(def.matrix)&&def.matrix.length===16){
          obj.matrix.fromArray(def.matrix);
          obj.matrix.decompose(obj.position,obj.quaternion,obj.scale);
        }else{
          if(def.translation)obj.position.fromArray(def.translation);
          if(def.rotation)obj.quaternion.fromArray(def.rotation);
          if(def.scale)obj.scale.fromArray(def.scale);
        }
        return obj;
      };

      const root=new THREE.Group();
      const sceneDef=json.scenes?.[json.scene||0];
      for(const nodeIdx of sceneDef?.nodes||[]){
        root.add(buildNode(nodeIdx));
      }
      if(onLoad)onLoad({scene:root,parser:parsed});
    }catch(err){
      if(onError)onError(err);
      else throw err;
    }
  }
}

if(typeof THREE!=='undefined'&&!THREE.GLTFLoader)THREE.GLTFLoader=ChurchGltfLoader;
if(typeof module!=='undefined')module.exports={parseGlbBuffer,ChurchGltfLoader};
