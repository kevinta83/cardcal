// Âm lịch (thuật toán Hồ Ngọc Đức). LUNAR = giờ Việt Nam (+7); LUNAR.jp = giờ Nhật (+9) dùng cho 旧暦, 六曜 và 二十四節気
const LUNAR_MK=(TZ)=>{const PI=Math.PI,INT=Math.floor;
function jd(dd,mm,yy){const a=INT((14-mm)/12),y=yy+4800-a,m=mm+12*a-3;let j=dd+INT((153*m+2)/5)+365*y+INT(y/4)-INT(y/100)+INT(y/400)-32045;if(j<2299161)j=dd+INT((153*m+2)/5)+365*y+INT(y/4)-32083;return j}
function newMoon(k){const T=k/1236.85,T2=T*T,T3=T2*T,dr=PI/180;let Jd1=2415020.75933+29.53058868*k+0.0001178*T2-0.000000155*T3;Jd1+=0.00033*Math.sin((166.56+132.87*T-0.009173*T2)*dr);
const M=359.2242+29.10535608*k-0.0000333*T2-0.00000347*T3,Mpr=306.0253+385.81691806*k+0.0107306*T2+0.00001236*T3,F=21.2964+390.67050646*k-0.0016528*T2-0.00000239*T3;
let C1=(0.1734-0.000393*T)*Math.sin(M*dr)+0.0021*Math.sin(2*dr*M)-0.4068*Math.sin(Mpr*dr)+0.0161*Math.sin(dr*2*Mpr)-0.0004*Math.sin(dr*3*Mpr)+0.0104*Math.sin(dr*2*F)-0.0051*Math.sin(dr*(M+Mpr))-0.0074*Math.sin(dr*(M-Mpr))+0.0004*Math.sin(dr*(2*F+M))-0.0004*Math.sin(dr*(2*F-M))-0.0006*Math.sin(dr*(2*F+Mpr))+0.0010*Math.sin(dr*(2*F-Mpr))+0.0005*Math.sin(dr*(2*Mpr+M));
const dt=T<-11?0.001+0.000839*T+0.0002261*T2-0.00000845*T3-0.000000081*T*T3:-0.000278+0.000265*T+0.000262*T2;return Jd1+C1-dt}
function sunLon(jdn){const T=(jdn-2451545.0)/36525,T2=T*T,dr=PI/180,M=357.52910+35999.05030*T-0.0001559*T2-0.00000048*T*T2;let DL=(1.914600-0.004817*T-0.000014*T2)*Math.sin(dr*M)+(0.019993-0.000101*T)*Math.sin(dr*2*M)+0.000290*Math.sin(dr*3*M);let L=(280.46645+36000.76983*T+0.0003032*T2+DL)*dr;L=L-PI*2*INT(L/(PI*2));return L}
const nmDay=k=>INT(newMoon(k)+0.5+TZ/24),sl=d=>INT(sunLon(d-0.5-TZ/24)/PI*6);
function m11(yy){const off=jd(31,12,yy)-2415021;const k=INT(off/29.530588853);let nm=nmDay(k);if(sl(nm)>=9)nm=nmDay(k-1);return nm}
function leapOff(a11){const k=INT((a11-2415021.076998695)/29.530588853+0.5);let last,i=1,arc=sl(nmDay(k+i));do{last=arc;i++;arc=sl(nmDay(k+i))}while(arc!=last&&i<14);return i-1}
const f=function(dd,mm,yy){const dn=jd(dd,mm,yy),k=INT((dn-2415021.076998695)/29.530588853);let ms=nmDay(k+1);if(ms>dn)ms=nmDay(k);
let a11=m11(yy),b11=a11,ly;if(a11>=ms){ly=yy;a11=m11(yy-1)}else{ly=yy+1;b11=m11(yy+1)}const ld=dn-ms+1,diff=INT((ms-a11)/29);let leap=0,lm=diff+11;
if(b11-a11>365){const lo=leapOff(a11);if(diff>=lo){lm=diff+10;if(diff==lo)leap=1}}if(lm>12)lm-=12;if(lm>=11&&diff<4)ly-=1;return {d:ld,m:lm,y:ly,leap}};
// 24 tiết khí: trả về 0..23 (kinh độ Mặt Trời/15°) nếu hôm đó Mặt Trời tới mốc đó, ngược lại -1
f.sekki=function(dd,mm,yy){const j=jd(dd,mm,yy)-0.5-TZ/24,a=INT(sunLon(j)/(PI/12)),b=INT(sunLon(j+1)/(PI/12));return a!==b?b:-1};
return f};
const LUNAR=LUNAR_MK(7);LUNAR.jp=LUNAR_MK(9);
