"""Build the phone variants from the original local GLBs with Pillow and numpy."""
from pathlib import Path
import struct,io,json,hashlib,gzip
from PIL import Image
import numpy as np
root=Path(__file__).parent/'dist'
dest=root/'phone964'
dest.mkdir(exist_ok=True)
def u(n):return struct.pack('<I',n)
def pad(b,c=b'\0'):return b+c*(-len(b)%4)
def save(name,b):
 p=dest/name
 p.parent.mkdir(parents=True,exist_ok=True)
 p.write_bytes(gzip.compress(b,compresslevel=7,mtime=0))
 return dict(bytes=len(b),gzipBytes=p.stat().st_size,sha256=hashlib.sha256(b).hexdigest(),compressedOnly=True)
def mobile(src):
 n=struct.unpack_from('<I',src,12)[0]
 j=json.loads(src[20:20+n])
 images={im['bufferView']:im for im in j.get('images',[])}
 def require(ext):
  for key in ('extensionsUsed','extensionsRequired'):
   if ext not in j.setdefault(key,[]):j[key].append(ext)
 blob=bytearray()
 for i,v in enumerate(j['bufferViews']):
  offset=n+28+v.get('byteOffset',0)
  b=src[offset:offset+v['byteLength']]
  if i in images:
   im=Image.open(io.BytesIO(b))
   im.thumbnail((768,768),Image.Resampling.LANCZOS)
   out=io.BytesIO()
   if 'A' in im.getbands():im.save(out,'PNG',optimize=True)
   else:im.convert('RGB').save(out,'JPEG',quality=83,optimize=True)
   web=io.BytesIO()
   im.save(web,'WEBP',quality=90 if 'nor' in images[i].get('name','').lower() else 84,method=5)
   if len(web.getvalue())<min(len(out.getvalue()),len(b))*.90:
    require('EXT_texture_webp')
    b=web.getvalue()
    images[i]['mimeType']='image/webp'
    for tex in j['textures']:
     if tex.get('source')==j['images'].index(images[i]):
      tex.setdefault('extensions',{})['EXT_texture_webp']={'source':tex.pop('source')}
   elif len(out.getvalue())<len(b):
    b=out.getvalue()
    images[i]['mimeType']='image/png' if b.startswith(b'\x89') else 'image/jpeg'
  v.update(byteOffset=len(blob),byteLength=len(b))
  blob.extend(pad(b))
 j['buffers'][0]['byteLength']=len(blob)
 # Keep positions, triangle topology and indices identical for collisions and existing LOD.
 attrs={a:k for m in j['meshes'] for p in m['primitives'] for k,a in p['attributes'].items()}
 for idx,k in attrs.items():
  a=j['accessors'][idx]
  if k not in ('NORMAL','TANGENT','TEXCOORD_0','COLOR_0') or a['componentType']!=5126:continue
  v=j['bufferViews'][a['bufferView']]
  dim=int(a['type'][-1])
  data=np.ndarray((a['count'],dim),'<f4',blob,v['byteOffset']+a.get('byteOffset',0),(v.get('byteStride',dim*4),4))
  scale=16384 if k=='TEXCOORD_0' else 2048
  data[:]=np.round(data*scale)/scale
  if k in ('NORMAL','TANGENT'):
   data[:,:3]/=np.maximum(1e-8,np.linalg.norm(data[:,:3],axis=1,keepdims=True))
  if 'min' in a:a.update(min=data.min(0).tolist(),max=data.max(0).tolist())
 # Pack normalized tangents as signed shorts. Reuse identical ranges without
 # sharing mutable Three.js attributes between individual pieces of furniture.
 packed={}
 for idx,k in attrs.items():
  if k!='TANGENT':continue
  a=j['accessors'][idx]
  v=j['bufferViews'][a['bufferView']]
  if a['componentType']!=5126 or a.get('byteOffset') or v['byteLength']!=16*a['count']:continue
  require('KHR_mesh_quantization')
  data=np.frombuffer(blob,'<f4',a['count']*4,v['byteOffset'])
  packed[a['bufferView']]=np.rint(np.clip(data,-1,1)*32767).astype('<i2').tobytes()
  a.update(componentType=5122,normalized=True)
  if 'byteStride' in v:v['byteStride']=8
 unique={}
 compact=bytearray()
 for i,v in enumerate(j['bufferViews']):
  offset=v['byteOffset']
  raw=packed.get(i,bytes(blob[offset:offset+v['byteLength']]))
  if raw not in unique:
   unique[raw]=len(compact)
   compact.extend(pad(raw))
  v.update(byteOffset=unique[raw],byteLength=len(raw))
 blob=compact
 j['buffers'][0]['byteLength']=len(blob)
 meta=pad(json.dumps(j,separators=(',',':')).encode(),b' ')
 return b'glTF'+u(2)+u(28+len(meta)+len(blob))+u(len(meta))+b'JSON'+meta+u(len(blob))+b'BIN\0'+blob
catalog={}
for path in json.loads((root/'geometry-compressed.json').read_text()):
 catalog[path]=save(path+'.gz',mobile(gzip.decompress((root/(path+'.gz')).read_bytes())))
 print(path,catalog[path]['gzipBytes'])
(dest/'geometry-compressed.json').write_text(json.dumps(catalog,separators=(',',':')))
# Three CubeUV packs all lower resolution faces below the highest mip.
atlas=np.frombuffer(gzip.decompress((root/'garden.bin.gz').read_bytes()),dtype='<u2').reshape(2048,1536,4)
print(save('garden.bin.gz',atlas[1536:,:384].tobytes()))
