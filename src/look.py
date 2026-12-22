import pickle,numpy as np,cv2,sys
F=pickle.load(open('/home/claude/dem/F.pkl','rb'))
# bbox view for themes; contact sheet
W,E,S,N=7.70,7.87,46.655,46.755
w=560;h=int(w*(N-S)/(E-W)*1.456)
ks=sorted({(a,b,t) for a,b,t,_ in F.values() if t!=1})
ims=[]
for k in ks:
    im=np.full((h,w,3),255,np.uint8);n=0
    for a,b,t,R in F.values():
        if (a,b,t)!=k: continue
        P=[np.int32([((x-W)/(E-W)*w*8,(N-y)/(N-S)*h*8) for x,y in r]) for r in R]
        if all((p.max(0)<0).any() or (p.min(0)>[w*8,h*8]).any() for p in P): continue
        n+=1
        if t==2: cv2.polylines(im,P,False,(200,60,0),1,cv2.LINE_AA,3)
        else: cv2.fillPoly(im,P,(90,170,60),cv2.LINE_AA,3)
    if n: cv2.putText(im,f'{k} n={n}',(6,20),0,.6,(0,0,255),2); ims.append(cv2.resize(im,None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA))
print(len(ims))
c=5
for pg in range(0,len(ims),25):
    x=ims[pg:pg+25]
    while len(x)%c: x.append(np.full_like(x[0],230))
    cv2.imwrite(f'/tmp/s{pg//25}.png',np.vstack([np.hstack(x[i:i+c]) for i in range(0,len(x),c)]))
