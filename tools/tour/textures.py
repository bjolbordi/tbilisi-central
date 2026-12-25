# Composes the tiling materials of tour 1.0 from CC0 sources (ambientCG.com) into colour pictures
# (1024 and 512 pixels) and strips of normal x | normal y | roughness (nr/).
#   python3 tools/tour/textures.py <sources> <output folder> [material ...]
# <sources> holds one folder per ambientCG asset with its "1K-JPG" download, e.g. Granite001A/Granite001A_1K-JPG_Color.jpg.
# Needs Pillow. The assets used are listed in web/tours/1.0/README.md.
import random,os,sys
from PIL import Image,ImageChops,ImageDraw,ImageEnhance,ImageFilter,ImageOps
if len(sys.argv)<3: sys.exit('usage: textures.py <sources> <output folder> [material ...]')
S=sys.argv[1].rstrip('/')+'/'; OUT=sys.argv[2]; only=sys.argv[3:]
N=1024
def src(a,k='Color'):
    d=S+a+'/'
    for f in os.listdir(d):
        if f.endswith('_'+k+'.jpg') or f.endswith('_'+k+'.png'): return Image.open(d+f)
    return None
class M:  # colour, normal x, normal y, roughness
    def __init__(s,c,x,y,r): s.c,s.x,s.y,s.r=c,x,y,r
def load(a,rough=None):
    c=src(a).convert('RGB'); n=src(a,'NormalGL'); w,h=c.size
    x,y=(n.convert('RGB').split()[:2] if n else (Image.new('L',(w,h),128),)*2)
    r=src(a,'Roughness'); r=r.convert('L') if r else Image.new('L',(w,h),160)
    if rough is not None: r=Image.new('L',(w,h),rough)
    return M(c,x,y,r)
def each(m,f): return M(*[f(i) for i in (m.c,m.x,m.y,m.r)])
def sized(m,w,h=None): return each(m,lambda i:i.resize((w,h or w),Image.LANCZOS))
def grade(c,sat=1,bri=1,con=1,mul=None):
    c=ImageEnhance.Color(c).enhance(sat); c=ImageEnhance.Contrast(c).enhance(con); c=ImageEnhance.Brightness(c).enhance(bri)
    if mul: c=ImageChops.multiply(c,Image.new('RGB',c.size,mul))
    return c
def mean(c): return c.resize((1,1),Image.BOX).getpixel((0,0))
def tone(c,rgb,keep=1.0):  # move the average to rgb, keep the detail
    m=mean(c); bands=[]
    for b,(a,t) in zip(c.split(),zip(m,rgb)): bands.append(b.point([max(0,min(255,int(t+(v-a)*keep))) for v in range(256)]))
    return Image.merge('RGB',bands)
def flat(i,k): return i.point([max(0,min(255,int(128+(v-128)*k))) for v in range(256)])
def bump(h,k=1.0):  # height map -> normal x,y (tiling)
    w,hh=h.size; big=Image.new('L',(w+16,hh+16))
    for a in (-1,0,1):
        for b in (-1,0,1): big.paste(h,(8+a*w,8+b*hh))
    x=big.filter(ImageFilter.Kernel((3,3),[1,0,-1,2,0,-2,1,0,-1],scale=8/k,offset=128)); y=big.filter(ImageFilter.Kernel((3,3),[-1,-2,-1,0,0,0,1,2,1],scale=8/k,offset=128))
    b=(8,8,8+w,8+hh); return x.crop(b),y.crop(b)
def addn(a,b): return ImageChops.add(a,b,1,-128)
def tiles(srcs,cols,rows,shift,joint,jc,var,seed,round_=2,jr=200,tint=None,deep=1.6):
    R=random.Random(seed); out=M(Image.new('RGB',(N,N),jc),Image.new('L',(N,N),128),Image.new('L',(N,N),128),Image.new('L',(N,N),jr))
    H=Image.new('L',(N,N),0); hd=ImageDraw.Draw(H); tw,th=N/cols,N/rows
    for r in range(rows):
        for c in range(-1,cols+1):
            x0=round(c*tw+(r%2)*shift*tw); y0=round(r*th); x1=round((c+1)*tw+(r%2)*shift*tw); y1=round((r+1)*th)
            if x1<=0 or x0>=N: continue
            key=(r,c%cols if not (r%2 and shift) else (c+cols)%cols); rr=random.Random(f'{seed}{key}')
            m=srcs[rr.randrange(len(srcs))]; w,h=x1-x0-joint,y1-y0-joint; W,HH=m.c.size
            a=rr.randrange(max(1,W-w)); b=rr.randrange(max(1,HH-h)); box=(a,b,a+w,b+h); flip=rr.random()<.5
            t=each(m,lambda i:i.crop(box)); v=1+rr.uniform(-var,var); tt=[int(255*min(1,v*q)) for q in (tint(rr) if tint else (1,1,1))]
            col=ImageEnhance.Brightness(t.c).enhance(max(v,1)) if v>1 else t.c
            col=ImageChops.multiply(col,Image.new('RGB',(w,h),tuple(tt)))
            p=(x0+joint//2,y0+joint//2); out.c.paste(col,p); out.x.paste(t.x,p); out.y.paste(t.y,p); out.r.paste(t.r,p)
            hd.rounded_rectangle((p[0],p[1],p[0]+w-1,p[1]+h-1),round_,fill=255)
    H=H.filter(ImageFilter.GaussianBlur(1.0)); bx,by=bump(H,deep); out.x,out.y=addn(out.x,bx),addn(out.y,by); return out
def rough(m,lo,hi):
    a=m.r.getextrema(); a=(a[0],max(a[1],a[0]+1)); m.r=m.r.point([max(0,min(255,int(lo+(v-a[0])/(a[1]-a[0])*(hi-lo)))) for v in range(256)]); return m
def noise(sig,seed,amp=40):
    R=random.Random(seed); s=N//sig; im=Image.new('L',(s,s)); im.putdata([128+R.randint(-amp,amp) for _ in range(s*s)])
    big=Image.new('L',(3*s,3*s)); [big.paste(im,(a*s,b*s)) for a in range(3) for b in range(3)]
    return big.resize((3*N,3*N),Image.BICUBIC).crop((N,N,2*N,2*N))
def modulate(c,n,k): # multiply colour by (1+k*(n-128)/128)
    f=n.point([max(0,min(255,int(255*(1+k*(v-128)/128)/(1+k)))) for v in range(256)]); return ImageEnhance.Brightness(ImageChops.multiply(c,Image.merge('RGB',(f,f,f)))).enhance(1+k)
T={}
def mat(f): T[f.__name__]=f; return f
def base(a,size=N,rep=1,rough_=None):
    m=sized(load(a,rough_),size)
    if rep>1:
        def t(i):
            o=Image.new(i.mode,(N,N)); [o.paste(i,(x*size,y*size)) for x in range(rep) for y in range(rep)]; return o
        m=each(m,t)
    return m
@mat
def plain():
    m=base('Plaster001'); m.c=Image.new('RGB',(N,N),(255,255,255)); m.x,m.y=flat(m.x,.18),flat(m.y,.18); m.r=Image.new('L',(N,N),128); m.c=modulate(m.c,noise(8,5,30),.02); return m
@mat
def granite():   # 2.4 m: 60 x 30 cm running bond, polished grey-beige
    a=load('Granite001A'); b=load('Granite005A'); a.c=tone(grade(a.c,.42),(158,149,137),1.05); b.c=tone(grade(b.c,.2),(152,144,134),1.05)
    for q in (a,b): q.x,q.y=flat(q.x,.12),flat(q.y,.12); q.r=Image.new('L',q.c.size,46)
    a,b=sized(a,520),sized(b,520)
    for q in (a,b): q.c=ImageEnhance.Contrast(q.c).enhance(.82)
    m=tiles([a,a,b],4,8,.5,3,(104,98,90),.055,11,1,120,deep=.45); return m
@mat
def graniteDark():
    a=load('Granite002A'); a.c=tone(grade(a.c,.2),(52,51,53),.42); a.x,a.y=flat(a.x,.1),flat(a.y,.1); a.r=Image.new('L',a.c.size,40); a=sized(a,520)
    return tiles([a],4,8,.5,3,(30,30,31),.12,12,1,110,deep=.4)
@mat
def stone():     # pale limestone and travertine cladding, 2.4 m, slabs 60 x 40
    a=load('Travertine014'); b=load('Concrete047A'); c=load('Marble012'); a.c=tone(grade(a.c,.0),(200,193,181),.34); b.c=tone(grade(b.c,.0),(202,195,183),.8); c.c=tone(grade(c.c,.2),(204,198,186),.6)
    for q in (a,b,c): q.x,q.y=flat(q.x,.3),flat(q.y,.3); q.r=Image.new('L',q.c.size,112)
    w=lambda r:(1,1-r.uniform(.004,.016),1-r.uniform(.01,.05))
    return tiles([a,b,c,c],4,6,.0,3,(150,143,131),.055,13,1,190,w,1.0)
@mat
def plaster():
    m=base('Plaster001'); m.c=tone(grade(m.c,.2),(236,233,226),.5); m.x,m.y=flat(m.x,.5),flat(m.y,.5); m.r=Image.new('L',(N,N),215); return m
@mat
def concrete():
    m=base('Concrete034'); m.c=tone(m.c,(170,167,161),1.1); return rough(m,150,220)
@mat
def concretePolished():
    m=base('Concrete031'); m.c=tone(grade(m.c,.5),(132,131,128),.75); m.x,m.y=flat(m.x,.25),flat(m.y,.25); return rough(m,62,120)
@mat
def panel():     # 1.2 m: four 60 cm metal ceiling panels with a perforated square, as in the photos
    c=Image.new('RGB',(N,N),(232,226,214)); d=ImageDraw.Draw(c); H=Image.new('L',(N,N),200); h=ImageDraw.Draw(H); n=N//2
    for a in range(2):
        for b in range(2):
            x,y=a*n,b*n; d.rectangle((x,y,x+n-1,y+n-1),outline=(150,145,136),width=3); h.rectangle((x,y,x+n-1,y+n-1),outline=60,width=4)
            q=82; d.rounded_rectangle((x+q,y+q,x+n-q,y+n-q),6,fill=(226,220,208),outline=(205,199,188),width=2); h.rounded_rectangle((x+q,y+q,x+n-q,y+n-q),6,fill=186)
            for i in range(27):
                for j in range(27):
                    u,v=x+q+12+i*12.4,y+q+12+j*12.4; d.ellipse((u-2.6,v-2.6,u+2.6,v+2.6),fill=(126,121,113))
    x,y=bump(H.filter(ImageFilter.GaussianBlur(1.2)),.9); return M(modulate(c,noise(128,3,30),.05),x,y,Image.new('L',(N,N),120))
@mat
def mineral():
    m=base('OfficeCeiling001'); m.c=tone(m.c,(226,225,220),.9); return rough(m,200,235)
@mat
def oak():
    m=base('WoodFloor051'); m.c=tone(grade(m.c,.72),(176,140,98),.95); m.x,m.y=flat(m.x,.6),flat(m.y,.6); return rough(m,70,130)
@mat
def rustic():
    m=base('Planks037A'); m.c=tone(grade(m.c,.95),(132,88,54),1.0); return rough(m,110,190)
@mat
def darkWood():
    m=base('WoodFloor064'); m.c=tone(grade(m.c,.6),(62,43,32),.7); m.x,m.y=flat(m.x,.4),flat(m.y,.4); return rough(m,60,110)
@mat
def tileBeige(): # 2.4 m: 60 cm porcelain
    a=load('Travertine009'); a.c=tone(grade(a.c,.75),(214,201,178),.8); a.x,a.y=flat(a.x,.1),flat(a.y,.1); a.r=Image.new('L',a.c.size,38); return tiles([a],4,4,0,4,(150,138,120),.025,14,2,130,deep=.6)
@mat
def tileLight():
    a=load('Marble012'); a.c=tone(grade(a.c,.12),(214,214,210),.28); a.x,a.y=flat(a.x,.05),flat(a.y,.05); a.r=Image.new('L',a.c.size,34); return tiles([a],4,4,0,3,(158,158,154),.015,15,2,130,deep=.5)
@mat
def asphalt():
    m=base('Asphalt031'); m.c=modulate(tone(grade(m.c,.5),(104,103,102),1.0),noise(128,8,60),.12); return rough(m,190,240)
@mat
def paver():     # 2.4 m: 60 x 40 grey granite flags, matt
    a=load('Granite005A'); b=load('Concrete047A'); a.c=tone(grade(a.c,.25),(150,147,141),.8); b.c=tone(grade(b.c,.25),(158,154,146),.9)
    for q in (a,b): q.r=Image.new('L',q.c.size,185)
    return tiles([a,b],4,6,.5,5,(96,93,88),.09,16,2,225,deep=1.5)
@mat
def steel():
    m=base('Metal009'); m.c=tone(grade(m.c,.15),(196,198,200),.6); m.x,m.y=flat(m.x,.5),flat(m.y,.5); return rough(m,70,105)
@mat
def groove():    # escalator tread: ribs along v, one 40 cm step per repeat
    c=Image.new('RGB',(N,N),(66,68,71)); d=ImageDraw.Draw(c); H=Image.new('L',(N,N),0); h=ImageDraw.Draw(H); n=64
    for i in range(n):
        x=i*N//n; d.rectangle((x+8,0,x+15,N),fill=(24,25,27)); d.rectangle((x,0,x+3,N),fill=(104,107,111)); h.rectangle((x,0,x+8,N),fill=255)
    x,y=bump(H.filter(ImageFilter.GaussianBlur(1)),1.2); return M(modulate(c,noise(16,4,50),.1),x,y,Image.new('L',(N,N),92))
@mat
def diamond():
    m=base('DiamondPlate008C'); m.c=tone(grade(m.c,.2),(70,71,74),.8); return rough(m,80,140)
@mat
def corrugated():
    m=base('Concrete034'); c=tone(m.c,(158,156,151),1.2); g=Image.new('L',(N,1)); import math; g.putdata([int(128+127*math.sin(i/N*2*math.pi*16)) for i in range(N)]); g=g.resize((N,N)); x,y=bump(g,2.2)
    return M(modulate(c,g,.10),x,y,Image.new('L',(N,N),150))
@mat
def grass():
    m=base('Grass004'); m.c=tone(grade(m.c,.75),(88,98,52),.9); return rough(m,200,240)
@mat
def ballast():
    m=base('Gravel022'); m.c=tone(grade(m.c,.35),(108,99,89),.85); return rough(m,200,240)
@mat
def bark():
    m=base('Bark014'); m.c=tone(grade(m.c,.4),(98,84,70),.9); return rough(m,210,245)
@mat
def fabric():
    m=base('Fabric061',512,2); m.c=tone(grade(m.c,0),(228,228,228),.7); m.x,m.y=flat(m.x,.6),flat(m.y,.6); m.r=Image.new('L',(N,N),228); return m
@mat
def blocks():    # distant apartment blocks: 24 m x 24 m, windows and loggias
    c=Image.new('RGB',(N,N),(186,176,160)); d=ImageDraw.Draw(c); R=random.Random(4); fl=8; b=N//fl; r=Image.new('L',(N,N),210); q=ImageDraw.Draw(r); H=Image.new('L',(N,N),200); h=ImageDraw.Draw(H)
    for j in range(fl):
        d.rectangle((0,j*b,N,j*b+6),fill=(150,141,127))
        for i in range(8):
            x,y=i*b+20,j*b+30; w=b-40; g=R.choice([(58,68,78),(74,84,92),(46,54,62),(92,99,104),(66,72,76)])
            if i%4==1: d.rectangle((i*b+4,y-6,(i+1)*b-4,(j+1)*b-6),fill=(150,142,130)); d.rectangle((i*b+10,y,(i+1)*b-10,y+48),fill=g); d.rectangle((i*b+4,y+52,(i+1)*b-4,(j+1)*b-8),fill=R.choice([(172,162,146),(160,150,136),(188,180,166)]))
            else: d.rectangle((x-5,y-5,x+w+5,y+67),fill=(206,199,186)); d.rectangle((x,y,x+w,y+62),fill=g); d.rectangle((x+w//2-2,y,x+w//2+2,y+62),fill=(206,199,186))
            q.rectangle((x,y,x+w,y+60),fill=60); h.rectangle((x,y,x+w,y+60),fill=60)
            if R.random()<.22: d.rectangle((x+w-26,y+66,x+w+6,y+86),fill=(214,212,206))
    x,y=bump(H.filter(ImageFilter.GaussianBlur(1)),1); con=load('Concrete047A'); return M(modulate(c,ImageOps.autocontrast(con.c.convert('L')),.10),x,y,r)
names=[k for k in T if not only or k in only]
os.makedirs(OUT+'/1024',exist_ok=True); os.makedirs(OUT+'/512',exist_ok=True); os.makedirs(OUT+'/nr',exist_ok=True)
def run(k):
    m=T[k](); m.c.save(f'{OUT}/1024/{k}.webp',quality=80,method=5); m.c.resize((512,512),Image.LANCZOS).save(f'{OUT}/512/{k}.webp',quality=78,method=5)
    s=Image.new('L',(1536,512)); [s.paste(i.resize((512,512),Image.LANCZOS),(j*512,0)) for j,i in enumerate((m.x,m.y,m.r))]; s.convert('RGB').save(f'{OUT}/nr/{k}.webp',quality=82,method=5)
    return k,mean(m.c)
if __name__=='__main__':
    from multiprocessing import Pool
    import multiprocessing as mp
    mp.set_start_method('fork',force=True)
    with Pool(8) as p:
        for k,a in p.imap(run,names): print(k,a,os.path.getsize(f'{OUT}/1024/{k}.webp')//1024,os.path.getsize(f'{OUT}/512/{k}.webp')//1024,os.path.getsize(f'{OUT}/nr/{k}.webp')//1024)
