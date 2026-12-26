"""Regression: Riot opaque shaders use meaningful RGB under zero-alpha masks."""
import importlib.util,io,json,struct,tempfile,unittest
from pathlib import Path
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('rift_export',ROOT/'tools/lol2gltf/prepare_rift.py')
export=importlib.util.module_from_spec(spec);spec.loader.exec_module(export)

class TextureExportTests(unittest.TestCase):
 def run_export(self,mode):
  image=Image.new('RGBA',(16,16),(220,45,75,0))
  for y in range(8):
   for x in range(16):image.putpixel((x,y),(30,180,80,255))
  png=io.BytesIO();image.save(png,format='PNG');data=png.getvalue()
  payload=b'geometry-unchanged'
  doc={'buffers':[{'byteLength':len(data)+len(payload)}],
       'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':len(data)},
                      {'buffer':0,'byteOffset':len(data),'byteLength':len(payload)}],
       'images':[{'bufferView':0,'mimeType':'image/png'}],
       'textures':[{'source':0}],
       'materials':[{'alphaMode':mode,'pbrMetallicRoughness':{'baseColorTexture':{'index':0}}}]}
  js=json.dumps(doc).encode();js+=b' '*(-len(js)%4);binary=data+payload;binary+=b'\0'*(-len(binary)%4)
  with tempfile.TemporaryDirectory() as directory:
   path=Path(directory)/'sample.glb'
   path.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(js)+len(binary))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(binary),b'BIN\0')+binary)
   export.optimize_glb(path);raw=path.read_bytes()
  length=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+length]);binary=raw[28+length:]
  view=doc['bufferViews'][1];start=view['byteOffset'];self.assertEqual(binary[start:start+view['byteLength']],payload)
  view=doc['bufferViews'][0];start=view['byteOffset']
  return Image.open(io.BytesIO(binary[start:start+view['byteLength']])).convert('RGBA')

 def test_opaque_mask_preserves_hidden_rgb(self):
  image=self.run_export('OPAQUE');r,g,b,a=image.getpixel((8,13))
  self.assertGreater(r,150);self.assertLess(g,90);self.assertEqual(a,255)

 def test_explicit_cutout_keeps_transparency(self):
  image=self.run_export('MASK')
  self.assertEqual(image.getpixel((8,13))[3],0)
  self.assertEqual(image.getpixel((8,2))[3],255)

if __name__=='__main__':unittest.main()
