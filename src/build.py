import sys,pickle,json,ctypes,heapq,math
sys.path.insert(0,'/home/claude/src')
import numpy as np,cv2
from scipy import ndimage as nd
from dem import mosaic
O='/home/claude/app/site/data/niederhorn/'
LA,LO=46.7106,7.7747; KX=111320*math.cos(math.radians(LA)); KZ=111170
F=pickle.load(open('/home/claude/dem/F.pkl','rb'))
X=lambda lon:(lon-LO)*KX
Z=lambda lat:-(lat-LA)*KZ
D={r:mosaic(r).astype(np.float32) for r in(1200,)}[1200]
W0,N0=6.65,47.51
def sample(x,z,order=3,src=None):
    lon=LO+x/KX; lat=LA-z/KZ
    return nd.map_coordinates(DS if src is None else src,[(N0-lat)*1200-.5,(lon-W0)*1200-.5],order=order,mode='nearest',output=np.float32,prefilter=order>1)
D[D<0]=np.nan
if np.isnan(D).any(): i=nd.distance_transform_edt(np.isnan(D),return_distances=False,return_indices=True);D=D[tuple(i)]
DS=cv2.GaussianBlur(D.astype(np.float32),(0,0),.55)
def noise(n,cell,wl,seed):
    r=np.random.default_rng(seed);m=int(n*cell/wl)+6;a=r.random((m,m),np.float32)*2-1
    c=np.arange(n)*cell/wl+2;gy,gx=np.meshgrid(c,c,indexing='ij');return nd.map_coordinates(a,[gy,gx],order=3,mode='nearest',output=np.float32)
class Win:
    def __init__(s,cx,cz,size,n): s.x0,s.z0,s.size,s.n,s.c=cx-size/2,cz-size/2,size,n,size/n
    def grid(s): c=(np.arange(s.n)+.5)*s.c; return np.meshgrid(s.x0+c,s.z0+c)
    def ras(s,keys,n,line=0,sup=1):
        im=np.zeros((n*sup,n*sup),np.uint8);k=n*sup/s.size
        for a,b,t,R in F.values():
            if (a,b) not in keys or t==1: continue
            P=[np.int32([((X(p)-s.x0)*k*16-8,(Z(q)-s.z0)*k*16-8) for p,q in r]) for r in R]
            if min(p.min() for p in P)<-2**27 : continue
            if t==2: cv2.polylines(im,P,False,255,max(1,line),cv2.LINE_8,4)
            else: cv2.fillPoly(im,P,255,cv2.LINE_8,4)
        return cv2.resize(im,(n,n),interpolation=cv2.INTER_AREA) if sup>1 else im
near=Win(1000,1000,12288,1024); mid=Win(8000,12000,65536,1024); far=Win(15000,5000,170000,1024)
FOR={(5,1)};LAKE={(11,1),(11,0)};ROCK={(18,2),(18,3)};SCR={(18,1)};ICE={(6,1)}
f01=lambda a:a.astype(np.float32)/255
# flat = lake detection in the DEM (lakes outside the OSM extract)
flat=(nd.maximum_filter(D,5)-nd.minimum_filter(D,5))<=1
lab,k=nd.label(flat);sz=nd.sum(flat,lab,range(k+1));big=(sz>60)[lab]
big=nd.binary_dilation(big,iterations=2).astype(np.float32)
def ao(h,c):
    o=np.zeros_like(h)
    for r in(3,8,20): o+=np.clip((cv2.GaussianBlur(h,(0,0),r)-h)/(r*c),-1,1)
    return np.clip(1-o*.9,.25,1)
def slope(h,c): gy,gx=np.gradient(h,c); return np.hypot(gx,gy)
def save(nm,a): 
    import os;from PIL import Image
    if a.dtype==np.uint16: cv2.imwrite(O+nm+'.png',a,[cv2.IMWRITE_PNG_COMPRESSION,9])
    else: Image.fromarray(a,{2:'L',3:{2:'LA',4:'RGBA'}.get(a.shape[-1])}[a.ndim]).save(O+nm+'.png',compress_level=9)
    print(nm,a.shape,a.dtype,os.path.getsize(O+nm+'.png')//1024,'KB')
u8=lambda a:np.clip(a*255+.5,0,255).astype(np.uint8)
meta={'lat':LA,'lon':LO,'kx':KX,'kz':KZ,'win':{}}
# ---- far
gx,gz=far.grid();h=sample(gx,gz,1);h=cv2.GaussianBlur(h,(0,0),.5)
save('far_h',np.uint16(np.clip(h,0,None)*10));w=sample(gx,gz,1,big)
save('far_a',np.dstack([u8(w),u8(ao(h,far.c))]))
# ---- mid
PK=json.load(open('/home/claude/src/peaks.json'))
gx2,gz2=np.meshgrid(mid.x0+(np.arange(2048)+.5)*32,mid.z0+(np.arange(2048)+.5)*32)
h=sample(gx2,gz2);n=2048;h0_=h.copy()
h+=.9*(h-cv2.GaussianBlur(h,(0,0),3.2))*np.clip((h-1100)/700,0,1)       # undo the 90 m smoothing on crests
sl_=cv2.GaussianBlur(slope(h,32),(0,0),1.5);al=np.clip((h-1500)/1300,0,1);amp=np.clip((sl_-.25)*1.5,0,1.4)*(.35+.95*al)
nn=lambda wl,sd:noise(n,32,wl,sd)
wx=nn(1500,31)*160;wz=nn(1500,32)*160
def ridge(wl,sd): return nd.map_coordinates(1-np.abs(nn(wl,sd))*2,[np.arange(n)[:,None]+wz/32,np.arange(n)[None,:]+wx/32],order=1,mode='nearest',output=np.float32)
h+=amp*(ridge(1150,33)*62+ridge(520,34)*40+ridge(240,35)*22+ridge(115,36)*10)
for nm,e,la,lo in PK:
    r=(X(lo)-gx2)**2+(Z(la)-gz2)**2;w=np.where(r<500**2,h0_,-1);j=np.unravel_index(w.argmax(),w.shape);r=(gx2-gx2[j])**2+(gz2-gz2[j])**2
    h+=np.exp(-r/(2*230**2))*(e+8-h[j])
h=np.ascontiguousarray(h,np.float32);hard=np.clip(.15+sl_*.75,0,.9).astype(np.float32)*np.clip((h-620)/300,0,1);hard=np.ascontiguousarray(hard,np.float32);hb=h.copy()
lib=ctypes.CDLL('/home/claude/src/ero.so');P=ctypes.POINTER(ctypes.c_float);lib.erode(h.ctypes.data_as(P),hard.ctypes.data_as(P),n,ctypes.c_float(32),3200000);print('mid erosion',float(np.abs(h-hb).mean()))
hmid=h
lake=f01(mid.ras(LAKE,2048,sup=2));fo=f01(mid.ras(FOR,2048,sup=2));ro=np.maximum(f01(mid.ras(ROCK,2048,sup=2)),.5*f01(mid.ras(SCR,2048,sup=2)));ice=f01(mid.ras(ICE,2048,sup=2))
lon=LO+gx2/KX;lat=LA-gz2/KZ;inside=((lon>7.70)&(lon<8.282)&(lat>46.521)&(lat<46.797)).astype(np.float32)
inside=cv2.GaussianBlur(inside,(0,0),6)
h2=h;s2=slope(cv2.GaussianBlur(h2,(0,0),1.5),32)
nz=noise(2048,32,900,1)*.5+noise(2048,32,300,2)*.35+noise(2048,32,110,3)*.25
syn=np.clip((nz+.55*np.clip(s2/.45,0,1.4)-.28)*3,0,1)*np.clip((1880-h2+nz*160)/90,0,1)*np.clip((s2-.06)/.1,0,1)
fo=fo*inside+syn*(1-inside)
srk=np.clip((s2-.85+nz*.25)*2.5,0,1)*np.clip((h2-900)/600,0,1)+np.clip((h2-2350+nz*250)/300,0,1)
ro=np.clip(np.maximum(ro,srk*np.where(fo>.5,.3,1)),0,1)
sice=np.clip((h2-2950+nz*250)/200,0,1)*np.clip((.75-s2)*4,0,1);ice=ice*inside+sice*(1-inside)
wl=sample(gx2,gz2,1,big);lake=np.maximum(lake,wl*(1-inside))
sett=f01(mid.ras({(4,i) for i in range(6)},2048,sup=2));sett=np.clip(cv2.GaussianBlur(sett,(0,0),1.2)*2.2,0,1)
lk_=cv2.GaussianBlur(np.float32(lake>.3),(0,0),1);flat_=nd.minimum_filter(h0_,5);h=np.where(lake>.3,flat_,h);hmid=h
save('mid_h',np.uint16(np.clip(h,0,None)*10))
save('mid_a',np.dstack([u8(fo),u8(ro),u8(lake),u8(ice)]));save('mid_b',np.dstack([u8(sett),u8(ao(h,32))]))
# ---- near
gx,gz=near.grid();h=sample(gx,gz);n=near.n
fo=f01(near.ras(FOR,2048,sup=2));lake=f01(near.ras(LAKE,2048,sup=2));ro=np.maximum(f01(near.ras(ROCK,2048,sup=2)),.5*f01(near.ras(SCR,2048,sup=2)))
f1=cv2.resize(fo,(n,n),interpolation=cv2.INTER_AREA);l1=cv2.resize(lake,(n,n),interpolation=cv2.INTER_AREA)
h-=14*cv2.GaussianBlur(f1,(0,0),4)              # the DEM is a surface model: take the canopy off
s=slope(cv2.GaussianBlur(h,(0,0),2),near.c)
base=h.copy();amp=np.clip((s-.18)*1.6,0,1.3)
rd=lambda wl,sd:1-np.abs(noise(n,near.c,wl,sd))*2
h+=amp*(rd(420,11)*13+rd(190,12)*8+rd(85,13)*4.5+rd(40,14)*2)
h+=noise(n,near.c,260,15)*3+noise(n,near.c,110,16)*1.6+noise(n,near.c,48,17)*.6
# limestone bands: terraces on the steep walls
st=36;q=(h+noise(n,near.c,500,18)*22+noise(n,near.c,120,19)*7)/st;fr=q-np.floor(q);t=fr**3*(fr*(fr*6-15)+10)
k_=np.clip((s-.62)*2.2,0,.85);h+=k_*(t-fr)*st
hard=np.clip(.25+s*1.1,0,1).astype(np.float32)
lib=ctypes.CDLL('/home/claude/src/ero.so');P=ctypes.POINTER(ctypes.c_float);h=np.ascontiguousarray(h,np.float32)
hb=h.copy();lib.erode(h.ctypes.data_as(P),hard.ctypes.data_as(P),n,ctypes.c_float(near.c),900000)
print('erosion',float(np.abs(h-hb).mean()),float((hb-h).max()))
h=h+np.clip(base-h,-45,45)*0  # keep
L=558.
lk=f01(near.ras({(11,1)},1024,sup=4));lb=nd.label(lk>.5)[0];ids=nd.sum(lk>.5,lb,range(lb.max()+1));thun=(lb==np.argmax(ids))
d_out=nd.distance_transform_edt(~thun)*near.c
h=np.where(thun,L,np.maximum(h,L+np.clip(d_out*.05,0,1.5)))
# blend into the mid level at the border
hm=nd.map_coordinates(hmid,[(gz-mid.z0)/32-.5,(gx-mid.x0)/32-.5],order=1,output=np.float32);e=np.minimum.reduce([np.arange(n)[None,:].repeat(n,0),np.arange(n)[:,None].repeat(n,1)]);e=np.minimum(e,e[::-1,::-1]);b=np.clip(e/50,0,1)
h=hm*(1-b)+h*b
save('near_h',np.uint16(np.clip(h,0,None)*10))
s=slope(h,near.c);s2=cv2.resize(s,(2048,2048),interpolation=cv2.INTER_CUBIC)
nz=noise(2048,6,120,21)*.5+noise(2048,6,40,22)*.4
fo=np.clip(fo*(1-np.clip((s2-1.25)*3,0,1)),0,1)
rk=np.clip((s2-.88+nz*.3)*3.5,0,1);ro=np.clip(np.maximum(ro*.85,rk),0,1)
def dist(keys,n,mx):
    k=n/near.size;S=[]
    for a,b,t,R in F.values():
        if t!=2 or (a,b) not in keys: continue
        for r in R:
            p=[((X(q)-near.x0)*k,(Z(w)-near.z0)*k) for q,w in r]
            if max(c[0] for c in p)<0 or min(c[0] for c in p)>n or max(c[1] for c in p)<0 or min(c[1] for c in p)>n: continue
            S+=[u+v for u,v in zip(p,p[1:])]
    S=np.ascontiguousarray(S,np.float32);d=np.full((n,n),1e9,np.float32);L_=ctypes.CDLL('/home/claude/src/sdf.so')
    L_.sdf(d.ctypes.data_as(P),n,ctypes.c_float(near.size/n),S.ctypes.data_as(P),len(S),ctypes.c_float(mx));return np.clip(np.sqrt(d)*near.size/n/mx,0,1)
road=dist({(9,i) for i in range(1,9)},2048,25.5);trail=dist({(7,1),(7,4),(7,6),(7,3)},4096,12.75)
save('near_a',np.dstack([u8(fo),u8(ro),u8(lake),u8(road)]))
save('near_b',np.dstack([u8(cv2.GaussianBlur(f01(near.ras({(4,i) for i in range(6)},2048,sup=2)),(0,0),1.0)),u8(cv2.resize(ao(h,near.c),(2048,2048)))]))
save('near_p',u8(trail))
for nm,w_ in(('near',near),('mid',mid),('far',far)): meta['win'][nm]=[w_.x0,w_.z0,w_.size]
# ---- buildings as oriented boxes
B=[]
for a,b,t,R in F.values():
    if a!=4 or t==2: continue
    p=np.float32([(X(q),Z(r)) for q,r in R[0]]);c=p.mean(0)
    if not(near.x0+60<c[0]<near.x0+near.size-60 and near.z0+60<c[1]<near.z0+near.size-60):continue
    (cx,cz),(w,d),an=cv2.minAreaRect(p)
    if w*d<9: continue
    if w<d: w,d,an=d,w,an+90
    B+= [round(cx),round(cz),round(w*10),round(d*10),round(an)%180,b]
print('buildings',len(B)//6)
# ---- routes over the real path network
G={};key=lambda p:(round(p[0]*1e5),round(p[1]*1e5))
for a,b,t,R in F.values():
    if t==2 and (a==7 and b in(1,4,6,3) or a==9):
        for r in R:
            for p,q in zip(r,r[1:]):
                l=math.hypot((p[0]-q[0])*KX,(p[1]-q[1])*KZ);k=(a,b)
                G.setdefault(key(p),[]).append((key(q),l,k));G.setdefault(key(q),[]).append((key(p),l,k))
def route(A,C,cost):
    nr=lambda la,lo:min(G,key=lambda k:math.hypot((k[0]/1e5-lo)*KX,(k[1]/1e5-la)*KZ))
    a,c=nr(*A),nr(*C);D_={a:0};pv={};Q=[(0,a)]
    while Q:
        d,u=heapq.heappop(Q)
        if u==c:break
        if d>D_[u]:continue
        for v,l,k in G[u]:
            e=d+l*cost(k)
            if e<D_.get(v,1e18):D_[v]=e;pv[v]=u;heapq.heappush(Q,(e,v))
    r=[c]
    while r[-1]!=a:
        if r[-1] not in pv: print('NO ROUTE',A,C);return []
        r.append(pv[r[-1]])
    r=r[::-1];return [(round((k[0]/1e5-LO)*KX,1),round(-(k[1]/1e5-LA)*KZ,1)) for k in r]
walk=route((46.7106,7.7747),(46.7333,7.8135),lambda k:1)
bike=route((46.7106,7.7747),(46.6935,7.790),lambda k:4 if k in((7,1),(7,6)) else 1)
for nm,r in(('walk',walk),('bike',bike)): print(nm,len(r),r[:2],r[-1:],round(sum(math.dist(a,b) for a,b in zip(r,r[1:]))),'m')
G1=[[ [round(X(p),1),round(Z(q),1)] for p,q in R[0]] for a,b,t,R in F.values() if (a,b)==(1,2) and abs(X(R[0][0][0]))<3000 and abs(Z(R[0][0][1]))<4000]
print('gondola',G1)
PK=[('Eiger',3967,46.5775,8.0053),('Mönch',4110,46.5584,7.9974),('Jungfrau',4158,46.5367,7.9626),('Schreckhorn',4078,46.5899,8.1180),('Finsteraarhorn',4274,46.5372,8.1261),('Wetterhorn',3690,46.6388,8.1158),('Blüemlisalp',3661,46.4889,7.7719),('Doldenhorn',3638,46.4672,7.7347),('Niesen',2362,46.6450,7.6514),('Stockhorn',2190,46.6939,7.5375),('Gemmenalphorn',2061,46.7325,7.8095),('Burgfeldstand',2063,46.7228,7.7935),('Breithorn',3780,46.4781,7.8786),('Balmhorn',3698,46.4250,7.6936)]
lab=[]
for nm,e,la,lo in PK:
    r=int((N0-la)*1200);c=int((lo-W0)*1200);w=D[r-9:r+10,c-9:c+10];j=np.unravel_index(w.argmax(),w.shape);print(nm,e,w.max(),j)
    lab.append([nm,e,round(X(W0+(c-9+j[1]+.5)/1200)),round(Z(N0-(r-9+j[0]+.5)/1200))])
meta.update(buildings=B,walk=walk,bike=bike,gondola=G1,peaks=lab)
json.dump(meta,open(O+'meta.json','w'),ensure_ascii=False,separators=(',',':'))
import os;print('meta',os.path.getsize(O+'meta.json')//1024,'KB');np.save('/tmp/h0.npy',h)
sh=lambda h,c:(lambda g:np.clip((g[1]*-.6+g[0]*-.6+1)/np.sqrt(1+g[0]**2+g[1]**2)/1.3,0,1))(np.gradient(h,c))
im=np.dstack([cv2.resize(sh(h,12)*255,(1000,1000))]*3).astype(np.uint8);im2=cv2.resize(np.dstack([lake,fo,ro])*255,(1000,1000)).astype(np.uint8)
for r,co in((walk,(0,0,255)),(bike,(255,0,0))): cv2.polylines(im,[np.int32([((x-near.x0)/12.288,(z-near.z0)/12.288) for x,z in r])],False,co,2)
cv2.imwrite('/tmp/n.jpg',np.hstack([im,im2]))
