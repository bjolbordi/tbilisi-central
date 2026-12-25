# The upper half of an equirectangular sky (Poly Haven, CC0: kloofendal_48d_partly_cloudy_puresky,
# the tonemapped JPG), in two sizes.
#   python3 tools/tour/sky.py <sky.jpg> <output folder>
import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
s,d=sys.argv[1:3]
i=Image.open(s).convert('RGB'); w,h=i.size; print(w,h)
i.crop((0,0,w,h//2)).resize((4096,1024),Image.LANCZOS).save(d+'/sky.webp',quality=88,method=6)
i.crop((0,0,w,h//2)).resize((2048,512),Image.LANCZOS).save(d+'/sky-s.webp',quality=86,method=6)
