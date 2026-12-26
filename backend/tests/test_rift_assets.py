"""Validate exported asset bounds and all six portable skybox faces."""
import collections, json, math, struct, unittest
from pathlib import Path
from PIL import Image

ASSETS=Path(__file__).resolve().parents[1]/'app/scenes/media/rift'

class RiftAssetsTests(unittest.TestCase):
 def test_all_native_physical_structures_and_level_props_are_present(self):
  data=json.loads((ASSETS/'structures.json').read_text())
  placed=data['objectPlacements']
  self.assertEqual(collections.Counter(p['kind'] for p in placed),{'inhibitor':6,'nexus':2,'fountain':2,'shop':2,'ambient':72})
  self.assertEqual(len({p['name'] for p in placed}),84)
  self.assertEqual(data['audit']['omitted'],[])
  for placement in placed:
   self.assertEqual(len(placement['matrix']),16)
   self.assertTrue(all(math.isfinite(v) for v in placement['matrix']))
   model=data['objects'][placement['model']]
   raw=(ASSETS/model['url']).read_bytes();n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n])
   self.assertEqual(struct.unpack_from('<I',raw,8)[0],len(raw))
   self.assertTrue(doc['images']);self.assertTrue(doc['meshes'])
   self.assertTrue({m['name'] for m in doc['materials']}-set(model['hiddenMaterials']))

 def test_turrets_have_native_unique_placements_and_intact_visible_materials(self):
  structures=json.loads((ASSETS/'structures.json').read_text())
  placements=structures['placements']
  self.assertEqual(len({p['name'] for p in placements}),22)
  for team in ['blue','red']:
   self.assertEqual(sum(p['team']==team for p in placements),11)
   model=structures['models'][team]
   raw=(ASSETS/model['url']).read_bytes()
   n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n])
   self.assertEqual(struct.unpack_from('<I',raw,8)[0],len(raw))
   names={m['name'] for m in doc['materials']}
   self.assertIn('Base',names-set(model['hiddenMaterials']))
   self.assertTrue(set(model['hiddenMaterials'])<=names)
   self.assertTrue(doc['images'])
  for placement in placements:
   self.assertEqual(len(placement['matrix']),16)
   x,y,z=placement['matrix'][12:15]
   self.assertTrue(0<x<15000 and 0<z<15000)
   self.assertTrue(-100<y<200)

 def test_glb_images_and_geometry_views_stay_within_binary_buffer(self):
  raw=(ASSETS/'rift.glb').read_bytes()
  magic,version,total=struct.unpack_from('<4sII',raw)
  self.assertEqual((magic,version,total),(b'glTF',2,len(raw)))
  n=struct.unpack_from('<I',raw,12)[0];doc=json.loads(raw[20:20+n])
  binary=raw[28+n:]
  self.assertIn('EXT_texture_webp',doc['extensionsRequired'])
  self.assertTrue(doc['meshes'])
  for view in doc['bufferViews']:
   start=view.get('byteOffset',0)
   self.assertEqual(start%4,0)
   self.assertLessEqual(start+view['byteLength'],len(binary))
  for image in doc['images']:
   self.assertEqual(image['mimeType'],'image/webp')
   view=doc['bufferViews'][image['bufferView']];start=view['byteOffset']
   self.assertEqual(binary[start:start+4],b'RIFF')
   self.assertEqual(binary[start+8:start+12],b'WEBP')

 def test_six_skybox_faces_have_matching_square_dimensions(self):
  sizes=[]
  for face in ['px','nx','py','ny','pz','nz']:
   with Image.open(ASSETS/(face+'.webp')) as image:
    self.assertEqual(image.width,image.height)
    sizes.append(image.size);image.verify()
  self.assertEqual(len(set(sizes)),1)

if __name__=='__main__':unittest.main()
