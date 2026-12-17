"""G3 Hunyuan3D runs (shape + texture). Run from the evo4n_ai3d folder with its venv:
    python run_g3.py REPO_hunyuan_g3_DIR OUT_DIR [jobs]
jobs: 'ai' (shape+paint from each ref photo), 'cad' (paint our CAD mesh from the front photos), default both.
Run from Q: (subst ASCII drive, see README_texture.txt). Settings mirror run_shape.py (octree 380, 50 steps, seed 12345, rembg). Adjust the two
from_pretrained lines to match README_texture.txt if the install uses other model folders."""
import os, sys, time, torch, trimesh
from PIL import Image
from hy3dgen.rembg import BackgroundRemover
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline, FloaterRemover, DegenerateFaceRemover, FaceReducer
from hy3dgen.texgen import Hunyuan3DPaintPipeline

src, out = sys.argv[1], sys.argv[2]
jobs = sys.argv[3].split(',') if len(sys.argv) > 3 else ['ai', 'cad']
os.makedirs(out, exist_ok=True)
refs = ['g3_front_product', 'g3_flying_front', 'g3_side_field']
rem = BackgroundRemover()
def img(n):
    im = Image.open(os.path.join(src, 'ref', n + '.png')).convert('RGB')
    return rem(im)

paint = None
def get_paint():
    global paint
    if paint is None:
        paint = Hunyuan3DPaintPipeline.from_pretrained('tencent/Hunyuan3D-2', subfolder='hunyuan3d-paint-v2-0-turbo')
    return paint

if 'ai' in jobs:
    shape = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained('tencent/Hunyuan3D-2', subfolder='hunyuan3d-dit-v2-0')  # full model (79 s at octree 380)
    for n in refs:
        t = time.time(); im = img(n)
        m = shape(image=im, num_inference_steps=50, octree_resolution=380, num_chunks=20000,
                  generator=torch.manual_seed(12345), output_type='trimesh')[0]
        m = FloaterRemover()(m); m = DegenerateFaceRemover()(m)
        m.export(os.path.join(out, n + '_shape.glb'))
        m = FaceReducer()(m, max_facenum=100000)
        torch.cuda.empty_cache()
        tm = get_paint()(m, image=im)
        tm.export(os.path.join(out, n + '_tex.glb'))
        print(n, 'done', round(time.time() - t), 's', flush=True)
    del shape; torch.cuda.empty_cache()

if 'cad' in jobs:
    for mn in ['g3_cad_paint_noprops', 'g3_cad_paint']:
        mesh = trimesh.load(os.path.join(src, 'mesh', mn + '.glb'), force='mesh')
        for n in ['g3_front_product', 'g3_flying_front']:
            t = time.time()
            tm = get_paint()(mesh.copy(), image=img(n))
            tm.export(os.path.join(out, mn + '__' + n + '.glb'))
            print(mn, n, 'done', round(time.time() - t), 's', flush=True)
