#include <math.h>
// exact distance to line segments (x0,z0,x1,z1 in texels), clipped at mx metres
void sdf(float*d,int n,float cell,const float*s,int m,float mx){int R=(int)(mx/cell)+2;
 for(int k=0;k<m;k++,s+=4){float ax=s[0],ay=s[1],bx=s[2]-ax,by=s[3]-ay,L=bx*bx+by*by;
  int x0=fmaxf(0,fminf(s[0],s[2])-R),x1=fminf(n-1,fmaxf(s[0],s[2])+R),y0=fmaxf(0,fminf(s[1],s[3])-R),y1=fminf(n-1,fmaxf(s[1],s[3])+R);
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px=x+.5f-ax,py=y+.5f-ay,t=L>0?fmaxf(0,fminf(1,(px*bx+py*by)/L)):0;px-=t*bx;py-=t*by;float q=(px*px+py*py);float*o=d+(long)y*n+x;if(q<*o)*o=q;}}}
