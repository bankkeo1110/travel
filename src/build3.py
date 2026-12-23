# Bakes one wild place from Copernicus GLO-90 heights (github.com/agran/vershiny-dem*). Cover is modelled from height, slope and noise.
import sys,os,json,gzip,math,ctypes,heapq,urllib.request,numpy as np,cv2
from concurrent.futures import ThreadPoolExecutor
from scipy import ndimage as nd
sys.path.insert(0,'/home/claude/src')
from wild import W as REG
nm=sys.argv[1];g=REG[nm];O='/home/claude/app/site/data/'+nm+'/';os.makedirs(O,exist_ok=True);T='/home/claude/dem/world/';os.makedirs(T,exist_ok=True)
LA,LO=g['o'];KX=111320*math.cos(math.radians(LA));KZ=111170;X=lambda lo:(lo-LO)*KX;Z=lambda la:-(la-LA)*KZ
HI={l.strip() for l in open('/tmp/hi.txt')};BA={l.strip() for l in open('/tmp/lo.txt')};SRC=[('vershiny-dem-hi','hi/0',1280,2,HI),('vershiny-dem','global/0',512,2,BA),('vershiny-dem','global/1',256,4,BA),('vershiny-dem','global/2',64,8,BA)]
def tile(lv,x,y):
    r,p,N,q,S=SRC[lv];f=f'tiles/{p}/{x}/{y}.bin.gz'
    if f not in S: return None
    c=T+f'{lv}_{x}_{y}'
    if not os.path.exists(c):
        for k in range(4):
            try: d=urllib.request.urlopen(f'https://raw.githubusercontent.com/agran/{r}/HEAD/{f}',timeout=60).read();open(c,'wb').write(d);break
            except Exception as e: err=e
        else: raise err
    return np.cumsum(np.frombuffer(gzip.open(c).read(),'<i2').reshape(256,256),1).astype(np.int16).astype(np.float32)*q
def mosaic(lv,half):                                 # half: metres around the centre
    N=SRC[lv][2];i0=int((LO+180-half/KX)*N)//256;i1=int((LO+180+half/KX)*N)//256;j0=int((90-LA-half/KZ)*N)//256;j1=int((90-LA+half/KZ)*N)//256
    m=np.full(((j1-j0+1)*256,(i1-i0+1)*256),np.nan,np.float32);J=[(x,y) for x in range(i0,i1+1) for y in range(j0,j1+1)]
    with ThreadPoolExecutor(8) as ex:
        for (x,y),t in zip(J,ex.map(lambda a:tile(lv,*a),J)):
            if t is not None: m[(y-j0)*256:(y-j0+1)*256,(x-i0)*256:(x-i0+1)*256]=t
    return m,N,i0*256,j0*256
def at(M,x,z,order=1): m,N,i,j=M;return cv2.remap(m,np.float32((LO+x/KX+180)*N-i),np.float32((90-LA+z/KZ)*N-j),cv2.INTER_CUBIC if order>1 else cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
def fill(lv,half):                                   # finest level first, coarser ones in the holes
    M=mosaic(lv,half);m,N,i,j=M
    for k in range(lv+1,4):
        if not np.isnan(m).any(): break
        c=mosaic(k,half+9000);c=(np.nan_to_num(c[0],nan=0),)+c[1:] if k==3 else c
        gx,gz=np.meshgrid(((np.arange(m.shape[1])+i)/N-180-LO)*KX,((np.arange(m.shape[0])+j)/N-90+LA)*KZ);m[:]=np.where(np.isnan(m),at(c,gx,gz),m)
    return np.nan_to_num(m,nan=0),N,i,j
near_,mid_,far_=(12288,1024),(65536,2048),(170000,1024)
M1=fill(0,36000);M2=fill(1,90000);print(nm,'dem',M1[0].shape,M1[0].min(),M1[0].max())
def water(M,cells):                                  # still water is perfectly flat in this DEM
    m=np.round(M[0]/2)*2;f=nd.maximum_filter(m,3)-nd.minimum_filter(m,3)==0;l,k=nd.label(f);s=nd.sum(f,l,range(k+1));w=np.where(s[l]>cells,1,0)*(l>0)
    if g.get('sea'): w=np.maximum(w,m<=0)
    lv=np.zeros(k+1);lv[1:]=nd.median(M[0],l,range(1,k+1)) if k else 0;L=np.where(w>0,lv[l],0);d,ix=nd.distance_transform_edt(w==0,return_indices=True);return np.float32(d<=1.6),np.float32(L[tuple(ix)])
w1,L1=water(M1,7);w2,L2=water(M2,30)
def noise(n,cell,wl,seed):
    r=np.random.default_rng(seed);m=int(n*cell/wl)+6;a=r.random((m,m),np.float32)*2-1;c=np.float32(np.arange(n)*cell/wl+2);return cv2.remap(a,np.tile(c,(n,1)),np.tile(c[:,None],(1,n)),cv2.INTER_CUBIC)
bl=lambda a,s:cv2.GaussianBlur(np.float32(a),(0,0),s)
def slope(h,c): a,b=np.gradient(h,c);return np.hypot(a,b)
def ao(h,c):
    o=np.zeros_like(h)
    for r in(3,8,20): o+=np.clip((bl(h,r)-h)/(r*c),-1,1)
    return np.clip(1-o*.9,.25,1)
def grid(w): s,n=w;c=(np.arange(n)+.5)*s/n-s/2;return np.meshgrid(c,c)
u8=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8);size=0
def save(k,a):
    global size;from PIL import Image
    if a.dtype==np.uint16: cv2.imwrite(O+k+'.png',a,[cv2.IMWRITE_PNG_COMPRESSION,9])
    else: Image.fromarray(a,'L' if a.ndim==2 else {2:'LA',4:'RGBA'}[a.shape[2]]).save(O+k+'.png',compress_level=9)
    size+=os.path.getsize(O+k+'.png')
lib=ctypes.CDLL('/home/claude/src/ero.so');P=ctypes.POINTER(ctypes.c_float)
def erode(h,hard,c,k): h=np.ascontiguousarray(h,np.float32);hard=np.ascontiguousarray(hard,np.float32);lib.erode(h.ctypes.data_as(P),hard.ctypes.data_as(P),len(h),ctypes.c_float(c),k);return h
top=max([p[1] for p in g['peaks']]+[M1[0].max()]);hs=5 if top>6400 else 10
E=lambda h:1850+(h-g['tree'])*1100/(g['snow']-g['tree'])   # height on the Alpine scale the shaders use
def cover(h,s,c,n):                                  # forest, rock, ice
    nz=noise(n,c,900,1)*.5+noise(n,c,300,2)*.35+noise(n,c,110,3)*.25;f=np.clip((nz+g['wood']*1.9-.85+.25*np.clip(s/.5,0,1))*2.6,0,1)*np.clip((g['tree']-h+nz*160)/90,0,1)*np.clip((1.35-s)*3,0,1)*(g['wood']>0)
    e=E(h);dry=g.get('dry',0);r=np.clip((s-.82+nz*.25+dry*.35)*2.6,0,1)+np.clip((e-2350+nz*260)/320,0,1)*.95+dry*np.clip(.45+nz*.8,0,1)*.7;return f,np.clip(r*np.where(f>.5,.35,1),0,1),np.clip((e-2950+nz*260)/200,0,1)*np.clip((.8-s)*4,0,1)
# ---- far
gx,gz=grid(far_);h=bl(at(M2,gx,gz),.5);w=at((w2,)+M2[1:],gx,gz);save('far_h',np.uint16(np.clip(h,0,None)*hs));save('far_a',np.dstack([u8(np.clip(w*2-.5,0,1)),u8(ao(h,far_[0]/far_[1]))]))
# ---- mid
n=2048;gx,gz=grid(mid_);h=bl(at(M1,gx,gz,3),1.1);h0=h.copy();lk=np.clip(bl(at((w1,)+M1[1:],gx,gz),1.5)*3-1,0,1);lv=at((L1,)+M1[1:],gx,gz)
sl=bl(slope(h,32),1.5);h+=.9*(h-bl(h,3.2))*np.clip(sl*1.6-.3,0,1);amp=np.clip((sl-.25)*1.5,0,1.4)*(.35+.95*np.clip((E(h)-1500)/1300,0,1))*g['rough']
wx,wz=noise(n,32,1500,31)*5,noise(n,32,1500,32)*5;ii=np.float32(np.arange(n));ridge=lambda wl,sd:cv2.remap(np.float32(1-np.abs(noise(n,32,wl,sd))*2),np.tile(ii,(n,1))+wx,np.tile(ii[:,None],(1,n))+wz,cv2.INTER_LINEAR)
h+=amp*(ridge(1150,33)*62+ridge(520,34)*40+ridge(240,35)*22+ridge(115,36)*10)
peaks=[]
for a,e,la,lo in g['peaks']:
    r=(X(lo)-gx)**2+(Z(la)-gz)**2
    if r.min()>1e4: peaks.append([a,e,round(X(lo)),round(Z(la))]);print('  far peak',a);continue
    for R_ in(600,1800):                             # the summit in the data nearest to the given point
        w=np.where(r<R_**2,h0,-1);j=np.unravel_index(w.argmax(),w.shape)
        if e*.93-70<h0[j]<e*1.03+40 and all(math.dist((gx[j],gz[j]),p[2:4])>500 for p in peaks): break
    else: print('  DROPPED',a,e,round(float(h0[j])),end=';');continue
    print('  peak',a,e,round(float(h0[j])),R_,end=';');r=(gx-gx[j])**2+(gz-gz[j])**2;h+=np.exp(-r/(2*230**2))*np.clip(e+8-h[j],-150,300);peaks.append([a,e,round(float(gx[j])),round(float(gz[j]))])
h=erode(h,np.clip(.15+sl*.75,0,.9),32,3200000);h=np.where(lk>.4,lv,np.maximum(h,np.where(bl(lk,3)>.02,lv+.6,-1e9)));hm=h
s=slope(bl(h,1.5),32);f,r,ice=cover(h,s,32,n);dryw=1-np.clip(lk*2,0,1)
save('mid_h',np.uint16(np.round(np.clip(h,0,None)*2)/2*hs));save('mid_a',np.dstack([u8(f*dryw),u8(r*dryw),u8(lk),u8(ice*dryw)]));save('mid_b',np.dstack([np.zeros((n,n),np.uint8),u8(ao(h,32)),np.zeros((n,n,2),np.uint8)]))
# ---- near
n=1024;c=12.;gx,gz=grid(near_);px=(gx+mid_[0]/2)/32-.5;pz=(gz+mid_[0]/2)/32-.5;hq=cv2.remap(np.float32(hm),np.float32(px),np.float32(pz),cv2.INTER_CUBIC);h=bl(hq,1.6)
s=slope(bl(h,2),c);amp=np.clip((s-.18)*1.6,0,1.3)*g['rough'];rd=lambda wl,sd:1-np.abs(noise(n,c,wl,sd))*2
h+=amp*(rd(420,11)*13+rd(190,12)*8+rd(85,13)*4.5+rd(40,14)*2)+noise(n,c,260,15)*3+noise(n,c,110,16)*1.6+noise(n,c,48,17)*.6
st=36;q=(h+noise(n,c,500,18)*22+noise(n,c,120,19)*7)/st;fr=q-np.floor(q);h+=np.clip((s-.62)*2.2,0,.85)*g['wall']*(fr**3*(fr*(fr*6-15)+10)-fr)*st
h=erode(h,np.clip(.25+s*1.1,0,1)*min(1,g['rough']),c,900000)
lw=np.clip(bl(at((w1,)+M1[1:],gx,gz),3)*3-1+noise(n,c,150,41)*.35,0,1);LV=at((L1,)+M1[1:],gx,gz);wet=lw>.5;meta_lake=-999
if wet.any():
    LV=np.where(wet,np.median(LV[wet]),LV) if np.ptp(LV[wet])<2 else LV;d,ix=nd.distance_transform_edt(~wet,return_indices=True);d*=c;L=LV[tuple(ix)];h=np.where(wet,LV,np.clip(h,np.where(d<60,L+np.clip(d*.06,.3,3),-1e9),np.where(d<70,L+2+d*(.5+g['wall']*1.2),1e9)));meta_lake=float(np.median(LV[wet]))
e=np.minimum(np.minimum(np.arange(n)[None,:],np.arange(n)[:,None]),np.minimum(n-1-np.arange(n)[None,:],n-1-np.arange(n)[:,None]));b=np.clip(e/50,0,1);h=np.where(wet,h,hq*(1-b)+h*b)
save('near_h',np.uint16(np.clip(h,0,None)*hs));s=slope(h,c)
# ---- routes: easiest line between the waypoints, then a trodden path along it
def route(pts,steep):
    k=2;H=cv2.resize(np.float32(h),(n//k,n//k),interpolation=cv2.INTER_AREA);Wt=cv2.resize(np.float32(wet),(n//k,n//k),interpolation=cv2.INTER_AREA)>.05;m=n//k;out=[];C=lambda la,lo:(int(np.clip((Z(la)+6144)/24,3,m-4)),int(np.clip((X(lo)+6144)/24,3,m-4)))
    LB,_=nd.label(~Wt);big=np.bincount(LB[LB>0]).argmax();y,x=np.nonzero(LB==big)      # stay on the largest piece of land
    def dry(p):
        if LB[p]==big: return p
        j=((y-p[0])**2+(x-p[1])**2).argmin();return int(y[j]),int(x[j])
    for A,B in zip(pts,pts[1:]):
        a,z=dry(C(*A)),dry(C(*B));D={a:0};pv={};Q=[(0,a)]
        while Q:
            f_,u=heapq.heappop(Q)
            if u==z: break
            for dy,dx in((0,1),(1,0),(0,-1),(-1,0),(1,1),(1,-1),(-1,1),(-1,-1),(1,2),(2,1),(-1,2),(2,-1),(1,-2),(-2,1),(-1,-2),(-2,-1)):
                v=(u[0]+dy,u[1]+dx)
                if not(2<v[0]<m-3 and 2<v[1]<m-3) or Wt[v]: continue
                l=24*math.hypot(dy,dx);t=abs(H[v]-H[u])/l;w=D[u]+l*(1+(t/steep)**2*3+(t>steep*2)*12)
                if w<D.get(v,1e18): D[v]=w;pv[v]=u;heapq.heappush(Q,(w+24*math.hypot(v[0]-z[0],v[1]-z[1]),v))
        r=[z]
        while r[-1]!=a: r.append(pv[r[-1]])
        out+=r[::-1][1 if out else 0:]
    p=np.float32([(x*24-6144+12,y*24-6144+12) for y,x in out]);t=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))];u=np.arange(0,t[-1],10.);q=np.stack([nd.gaussian_filter1d(np.interp(u,t,p[:,i]),3.5,mode='nearest') for i in(0,1)],1);return [(round(float(a),1),round(float(b),1)) for a,b in q]
hat=lambda x,z:float(h[int(np.clip((z+6144)/12,0,n-1)),int(np.clip((x+6144)/12,0,n-1))]);R={k:route(g[k],.35 if k=='walk' else .22) for k in('walk','bike')} if 'walk' in g else dict.fromkeys(('walk','bike'),[(0,0),(10,0)])   # vnbake.py brings mapped routes
for k,r_ in R.items(): e=[hat(*q) for q in r_];print('\n  route',k,round(sum(math.dist(a,b) for a,b in zip(r_,r_[1:]))),'m',round(e[0]),'->',round(e[-1]),'range',round(min(e)),round(max(e)),end='')
sdf=ctypes.CDLL('/home/claude/src/sdf.so')
def dist(rs,m,mx): S=np.ascontiguousarray([[(v+6144)*m/12288 for v in(*a,*b)] for r in rs for a,b in zip(r,r[1:])],np.float32);d=np.full((m,m),1e9,np.float32);sdf.sdf(d.ctypes.data_as(P),m,ctypes.c_float(12288/m),S.ctypes.data_as(P),len(S),ctypes.c_float(mx));return np.clip(np.sqrt(d)*12288/m/mx,0,1)
save('near_p',u8(dist(R.values(),4096,12.75)))
m=2048;s2=cv2.resize(np.float32(s),(m,m),interpolation=cv2.INTER_CUBIC);h2=cv2.resize(np.float32(h),(m,m),interpolation=cv2.INTER_CUBIC);f,r,_=cover(h2,s2,6,m);nz=noise(m,6,120,21)*.5+noise(m,6,40,22)*.4;f=f*np.clip(.75+nz,0,1);r=np.maximum(r,np.clip((s2-.88+nz*.3)*3.5,0,1));wt=cv2.resize(np.float32(lw),(m,m),interpolation=cv2.INTER_CUBIC);dw=1-np.clip(wt*2,0,1)
save('near_a',np.dstack([u8(f*dw),u8(np.clip(r,0,1)*dw),u8(wt),np.full((m,m),255,np.uint8)]));save('near_b',np.dstack([np.zeros((m,m),np.uint8),u8(cv2.resize(np.float32(ao(h,c)),(m,m))),np.zeros((m,m,2),np.uint8)]))
marks=[[k[0],round(X(k[2]),1),round(Z(k[1]),1),*k[3:]] for k in g.get('marks',[])]
meta=dict(lat=LA,lon=LO,kx=KX,kz=KZ,win={k:[-w[0]/2,-w[0]/2,w[0]] for k,w in(('near',near_),('mid',mid_),('far',far_))},hs=hs,lake=meta_lake,bio=[round(1100/(g['snow']-g['tree']),4),round(1850-g['tree']*1100/(g['snow']-g['tree'])),round(float(max(hm.max(),top))+100)],tint=g.get('tint',(1,1,1)),leafy=g.get('leafy',0),routes={nm:R},peaks=peaks+[[a,0,round(X(lo)),round(Z(la)),u] for a,la,lo,u in g.get('sights',[])],marks=marks,buildings=[],bs=8)
if 'view' in g: a_,b_,u_,c_,d_,h_=g['view'];meta['view']=[round(X(b_)),u_,round(Z(a_)),round(X(d_)),h_,round(Z(c_))]
json.dump(meta,open(O+'meta.json','w'),ensure_ascii=False,separators=(',',':'))
open(O+'SOURCES.txt','w').write('Heights: Copernicus DEM GLO-90, (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved. Read from github.com/agran/vershiny-dem-hi and vershiny-dem.\nDetail finer than ~90 m, forest, rock, ice, shorelines and the two routes are modelled, not surveyed.\n')
print('\n  water %.1f%% near, %.1f%% mid; height at centre %d; %.1f MB'%(100*wet.mean(),100*(lk>.5).mean(),hat(0,0),size/1e6))
G=np.gradient(h,c);sh=np.clip((-G[1]*.6-G[0]*.6+1)/np.sqrt(1+G[0]**2+G[1]**2)/1.3,0,1)*255;im=np.dstack([sh]*3).astype(np.uint8);im[wet]=(170,110,40);t=cv2.resize(f,(n,n));im[...,1]=np.where(wet,im[...,1],np.clip(im[...,1]+t*50,0,255))
for k,col in(('walk',(0,0,255)),('bike',(255,0,0))): cv2.polylines(im,[np.int32([((x+6144)/12,(z+6144)/12) for x,z in R[k]])],False,col,3)
G=np.gradient(hm,32);sh=np.clip((-G[1]*.6-G[0]*.6+1)/np.sqrt(1+G[0]**2+G[1]**2)/1.3,0,1)*255;i2=np.dstack([sh]*3).astype(np.uint8);i2[lk>.5]=(170,110,40);cv2.imwrite(f'/tmp/w_{nm}.jpg',np.hstack([cv2.resize(im,(500,500)),cv2.resize(i2,(500,500))]))
