// droplet erosion on a height grid (metres). args: n cell seedcount
#include <math.h>
#include <stdlib.h>
static unsigned s=12345;static float rnd(){s=s*1664525u+1013904223u;return (s>>8)/16777216.f;}
void erode(float*h,float*hard,int n,float cell,int drops){
 for(int d=0;d<drops;d++){float x=2+rnd()*(n-5),y=2+rnd()*(n-5),dx=0,dy=0,v=1,w=1,sed=0;
  for(int k=0;k<70;k++){int i=x,j=y;float u=x-i,t=y-j;float*p=h+j*n+i;
   float gx=(p[1]-p[0])*(1-t)+(p[n+1]-p[n])*t,gy=(p[n]-p[0])*(1-u)+(p[n+1]-p[1])*u;
   float h0=(p[0]*(1-u)+p[1]*u)*(1-t)+(p[n]*(1-u)+p[n+1]*u)*t;
   dx=dx*.25f-gx*.75f;dy=dy*.25f-gy*.75f;float l=sqrtf(dx*dx+dy*dy);if(l<1e-5f)break;dx/=l;dy/=l;
   float nx=x+dx,ny=y+dy;if(nx<1||ny<1||nx>n-3||ny>n-3)break;
   int a=nx,b=ny;float U=nx-a,T=ny-b;float*q=h+b*n+a;float h1=(q[0]*(1-U)+q[1]*U)*(1-T)+(q[n]*(1-U)+q[n+1]*U)*T;
   float dh=h1-h0,slope=-dh/cell,cap=fmaxf(slope,.02f)*v*w*3.f;
   if(sed>cap||dh>0){float dep=dh>0?fminf(dh,sed):(sed-cap)*.25f;sed-=dep;
     p[0]+=dep*(1-u)*(1-t);p[1]+=dep*u*(1-t);p[n]+=dep*(1-u)*t;p[n+1]+=dep*u*t;}
   else{float e=fminf((cap-sed)*.22f,-dh)*hard[j*n+i];sed+=e;
     p[0]-=e*(1-u)*(1-t);p[1]-=e*u*(1-t);p[n]-=e*(1-u)*t;p[n+1]-=e*u*t;}
   v=sqrtf(fmaxf(0.01f,v*v*.9f-dh*.02f));if(v>4)v=4;w*=.97f;x=nx;y=ny;}}
}
