import json
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from app import champions3d

class ChampionModelsTests(unittest.TestCase):
    def test_rejects_paths(self):
        for name in ['../Aatrox','Aatrox.glb','a/b','a;b','', 'A'*41]:
            with self.assertRaises(ValueError): champions3d.status(name)

    def test_cache_read_does_not_convert(self):
        with tempfile.TemporaryDirectory() as folder:
            out=Path(folder)
            (out/'Aatrox.glb').write_bytes(b'glTF')
            (out/'Aatrox.json').write_text(json.dumps({'id':'Aatrox','url':'/scenes/media/champions/Aatrox.glb','animation':'idle'}))
            with patch.object(champions3d,'OUTPUT',out), patch.object(champions3d._pool,'submit') as submit:
                self.assertEqual(champions3d.request('aatrox')['status'],'ready')
                submit.assert_not_called()

    def test_duplicate_selection_converts_once(self):
        with tempfile.TemporaryDirectory() as folder:
            game=Path(folder); wads=game/'DATA/FINAL/Champions'; wads.mkdir(parents=True)
            (wads/'Newchamp.wad.client').touch()
            with patch.object(champions3d,'GAME',game), patch.object(champions3d,'OUTPUT',game/'output'), patch.object(champions3d,'_jobs',{}), patch.object(champions3d._pool,'submit') as submit:
                self.assertEqual(champions3d.request('Newchamp')['status'],'preparing')
                self.assertEqual(champions3d.request('newchamp')['status'],'preparing')
                submit.assert_called_once()

    def test_death_cache_is_separate_from_idle(self):
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder);idle=root/'champions';death=root/'champions-death'
            idle.mkdir();death.mkdir()
            for output,animation in [(idle,'idle'),(death,'death')]:
                (output/'Ashe.glb').write_bytes(b'glTF')
                (output/'Ashe.json').write_text(json.dumps({'id':'Ashe','url':animation,'animation':animation}))
            with patch.object(champions3d,'OUTPUT',idle),patch.object(champions3d._pool,'submit') as submit:
                self.assertEqual(champions3d.request('Ashe')['animation'],'idle')
                self.assertEqual(champions3d.request('Ashe','death')['animation'],'death')
                submit.assert_not_called()
                with self.assertRaises(ValueError):champions3d.status('Ashe','../death')

    def test_missing_game_uses_fallback(self):
        with tempfile.TemporaryDirectory() as folder:
            with patch.object(champions3d,'GAME',Path(folder)), patch.object(champions3d,'OUTPUT',Path(folder)), patch.object(champions3d,'_jobs',{}):
                self.assertEqual(champions3d.request('Unknown')['status'],'unavailable')

    def test_prepared_glbs_include_skeleton_textures_and_idle(self):
        for name in ['Aatrox','Camille','Viego','LeeSin','Orianna','Azir','Kaisa','Jinx','Leona','Thresh']:
            data=(champions3d.OUTPUT/(name+'.glb')).read_bytes()
            self.assertEqual(data[:4],b'glTF')
            length=struct.unpack_from('<I',data,12)[0]
            doc=json.loads(data[20:20+length])
            self.assertTrue(doc['skins'])
            self.assertTrue(doc['images'])
            self.assertEqual(doc['animations'][0]['name'],'idle')
            self.assertTrue(doc['animations'][0]['channels'])

    def test_current_match_deaths_have_native_clips(self):
        for name in ['Pantheon','Kayn','Xerath','Caitlyn','Amumu','Sett','Viego','Sylas','MissFortune','Morgana']:
            output=champions3d.OUTPUT.parent/'champions-death'
            data=(output/(name+'.glb')).read_bytes()
            length=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+length])
            clip=doc['animations'][0]
            self.assertEqual(clip['name'],'death',name)
            self.assertTrue(clip['channels'],name)
            self.assertTrue(doc['skins'] and doc['images'],name)
            meta=json.loads((output/(name+'.json')).read_text())
            self.assertIn('death',meta['deathSource'])

    def test_corrected_assets_keep_face_and_use_diffuse_not_gloss(self):
        viego=json.loads((champions3d.OUTPUT/'Viego.json').read_text())
        self.assertNotIn('Default',viego['hiddenMaterials'])
        self.assertNotIn('Body',viego['hiddenMaterials'])
        self.assertIn('Wraith',viego['hiddenMaterials'])
        orianna=json.loads((champions3d.OUTPUT/'Orianna.json').read_text())
        self.assertEqual(orianna['textures']['lambert2'],'assets/particles/orianna_base_tx_cm.tex')

if __name__=='__main__': unittest.main()
