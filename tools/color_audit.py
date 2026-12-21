#!/usr/bin/env python3
"""Colour audit for the iOS palette, the Human Shaped method (DECISIONS 2026-11-28):
OKLCH hue/chroma of every ground, the hue gap between each ground and each accent (a
tinted ground near-opposite its accent reads as a clash at any contrast; keep grounds
chroma <= ~0.02), and WCAG + APCA for text (Lc 75 small text, 60 secondary, 45 minimum).
Run: python3 tools/color_audit.py   (keep FIX in sync with DesignSystem.swift)"""
import math, sys
def h2rgb(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))
def lin(c): return c/12.92 if c<=0.04045 else ((c+0.055)/1.055)**2.4
def oklch(rgb):
    r,g,b=[lin(c) for c in rgb]
    l=0.4122214708*r+0.5363325363*g+0.0514459929*b
    m=0.2119034982*r+0.6806995451*g+0.1073969566*b
    s=0.0883024619*r+0.2817188376*g+0.6299787005*b
    l,m,s=[x**(1/3) for x in (l,m,s)]
    L=0.2104542553*l+0.7936177850*m-0.0040720468*s
    a=1.9779984951*l-2.4285922050*m+0.4505937099*s
    bb=0.0259040371*l+0.7827717662*m-0.8086757660*s
    C=math.hypot(a,bb); H=math.degrees(math.atan2(bb,a))%360
    return L,C,H
def lum(rgb): r,g,b=[lin(c) for c in rgb]; return 0.2126*r+0.7152*g+0.0722*b
def wcag(fg,bg):
    a,b=lum(fg),lum(bg); return (max(a,b)+0.05)/(min(a,b)+0.05)
def apca(fg,bg):
    def y(rgb): r,g,b=[c**2.4 for c in rgb]; return 0.2126729*r+0.7151522*g+0.0721750*b
    Yt,Yb=y(fg),y(bg)
    clamp=lambda Y: Y if Y>0.022 else Y+(0.022-Y)**1.414
    Yt,Yb=clamp(Yt),clamp(Yb)
    if Yb>Yt: S=(Yb**0.56-Yt**0.57)*1.14; Lc=0 if S<0.1 else S-0.027
    else: S=(Yb**0.65-Yt**0.62)*1.14; Lc=0 if S>-0.1 else S+0.027
    return round(Lc*100,1)
def mix(a,b,t): return tuple(x+(y-x)*t for x,y in zip(a,b))
def light_lighten(rgb,t): return tuple(c+(1-c)*t for c in rgb)
def hx(rgb): return '#'+''.join(f'{round(c*255):02X}' for c in rgb)
def legible(a,bg,dark):
    t=0; c=a
    while wcag(c,bg)<(7.5 if dark else 4.5) and t<1:
        t+=0.02; c=tuple(x+(1-x)*t for x in a) if dark else tuple(x*(1-t) for x in a)
    return c
def hue_gap(h1,h2): d=abs(h1-h2)%360; return min(d,360-d)

ACC={'Blue':'#0047FF','Coral':'#FF5C35','Lime':'#B8E04A','Purple':'#AF52DE','Pink':'#FF2D55','Orange':'#FF9500','Teal':'#34C759'}
FIX={'ink_l':'#0A0A0A','ink_d':'#F0F4F8','card_l':'#FFFFFF','card_d':'#1C1D20','sec_l':'#5A5A5A','sec_d':'#C2C7CD',
     'ter_l':'#6B6B6B','ter_d':'#9AA0A7','border_l':'#E0E0E0','border_d':'#3A3D42','link_l':'#0047FF','link_d':'#5DB8D0',
     'lime':'#B8E04A','blue':'#0047FF','bubble_d':'#26282C'}
def paper(acc,dark):
    a=h2rgb(acc)
    if dark: return mix((0.059,0.063,0.071),a,0.05)
    return tuple(1-(1-c)*0.06 for c in a)
print("== Fixed surfaces (OKLCH L C H) ==")
for k in ['card_l','card_d','border_d','sec_d','ter_d','bubble_d','link_d']:
    L,C,H=oklch(h2rgb(FIX[k])); print(f"{k:9} {FIX[k]}  L{L:.3f} C{C:.3f} H{H:5.1f}")
print("\n== Per accent ==")
for name,acc in ACC.items():
    A=h2rgb(acc); La,Ca,Ha=oklch(A); legible_d=light_lighten(A,0.28)
    for dark in (False,True):
        mode='dark' if dark else 'light'
        P=paper(acc,dark); Lp,Cp,Hp=oklch(P)
        card=mix(h2rgb('#1C1D20'),A,0.035) if dark else h2rgb('#FFFFFF')
        Lc_,Cc,Hc=oklch(card)
        fgacc=legible(A,card,dark)
        link=fgacc
        ink=h2rgb(FIX['ink_d' if dark else 'ink_l']); sec=h2rgb(FIX['sec_d' if dark else 'sec_l']); ter=h2rgb(FIX['ter_d' if dark else 'ter_l'])
        print(f"{name:6} {mode:5} accent H{Ha:5.1f} C{Ca:.3f} | paper {hx(P)} C{Cp:.3f} H{Hp:5.1f} | card gap {hue_gap(Ha,Hc):5.1f} (card C{Cc:.3f})"
              f" | accentTxt/card WCAG {wcag(fgacc,card):4.2f} APCA {apca(fgacc,card):6.1f} | accentTxt/paper APCA {apca(fgacc,P):6.1f}"
              f" | link/card APCA {apca(link,card):6.1f} link-vs-accent hue gap {hue_gap(oklch(link)[2],Ha):5.1f}")
print("\n== Text on surfaces ==")
for dark in (False,True):
    mode='dark' if dark else 'light'
    card=h2rgb(FIX['card_d' if dark else 'card_l'])
    for k in ['ink','sec','ter']:
        fg=h2rgb(FIX[f'{k}_{"d" if dark else "l"}'])
        print(f"{mode:5} {k:3} on card WCAG {wcag(fg,card):5.2f} APCA {apca(fg,card):6.1f}")
    lime=h2rgb('#B8E04A' if dark else '#4A7300'); print(f"{mode:5} repost on card WCAG {wcag(lime,card):5.2f} APCA {apca(lime,card):6.1f}")
print("\n== Reply depth rule colors vs each accent (hue gap) ==")
depth=['#0047FF','#FF9500','#AF52DE','#FF2D55','#5856D6','#34C759']
import itertools
print("depth hues:",[round(oklch(h2rgb(d))[2]) for d in depth])
