"""Builds public/index.html from page.html and the drawings. Run: python3 design/build.py"""
import random
from pathlib import Path
HERE=Path(__file__).parent
random.seed(4)
def gop(x,base,w,tiers,c,lit='#ffd98a'):
    """temple tower centred on x: c=(face,shade,trim)"""
    o=[];th=w*.155;y=base-w*.34
    o.append(f'<path d="M{x-w/2:.0f} {base}V{y:.0f}h{w:.0f}V{base}z" fill="{c[0]}"/><path d="M{x+w*.22:.0f} {base}V{y:.0f}h{w*.28:.0f}V{base}z" fill="{c[1]}"/>')
    for k in(-.4,-.28,.24,.36): o.append(f'<path d="M{x+k*w:.1f} {base}V{y+w*.07:.1f}h{w*.045:.1f}V{base}z" fill="{c[2]}"/>')
    d=w*.1; o.append(f'<path d="M{x-d:.1f} {base}V{base-w*.18:.1f}q{d:.1f} {-w*.12:.1f} {2*d:.1f} 0V{base}z" fill="{lit}"/>')
    ww=w*.94
    for i in range(tiers):
        nw=ww*.875; h=th*(1-.045*i); t=y-h
        o.append(f'<path d="M{x-ww/2:.1f} {y:.1f}L{x-nw/2:.1f} {t:.1f}h{nw:.1f}L{x+ww/2:.1f} {y:.1f}z" fill="{c[0]}"/>')
        o.append(f'<path d="M{x+ww*.2:.1f} {y:.1f}L{x+nw*.2:.1f} {t:.1f}H{x+nw/2:.1f}L{x+ww/2:.1f} {y:.1f}z" fill="{c[1]}"/>')
        n=max(3,9-i); 
        for k in range(n):
            if n%2 and k==n//2: continue
            fx=x-nw/2+nw*(k+.5)/n; a=nw/n*.24
            o.append(f'<path d="M{fx-a:.1f} {y-h*.12:.1f}V{y-h*.5:.1f}q{a:.1f} {-h*.34:.1f} {2*a:.1f} 0V{y-h*.12:.1f}z" fill="{c[2]}"/>')
        a=nw*.05+1
        o.append(f'<path d="M{x-a:.1f} {y-h*.1:.1f}V{y-h*.6:.1f}h{2*a:.1f}V{y-h*.1:.1f}z" fill="{lit}"/>')
        o.append(f'<path d="M{x-ww/2-w*.018:.1f} {y-h*.1:.1f}h{ww+w*.036:.1f}v{h*.12:.1f}h{-(ww+w*.036):.1f}z" fill="{c[2]}"/>')
        ww=nw;y=t
    r=w*.13
    o.append(f'<path d="M{x-ww/2-w*.03:.1f} {y:.1f}q{w*.01:.1f} {-r:.1f} {w*.07:.1f} {-r:.1f}H{x+ww/2-w*.04:.1f}q{w*.06:.1f} 0 {w*.07:.1f} {r:.1f}z" fill="{c[0]}"/><path d="M{x-ww/2-w*.03:.1f} {y:.1f}h{ww+w*.06:.1f}v{-r*.2:.1f}h{-(ww+w*.06):.1f}z" fill="{c[2]}"/>')
    for k in range(tiers if tiers%2 else tiers+1):
        n=tiers if tiers%2 else tiers+1; fx=x-ww*.4+ww*.8*k/(n-1)
        o.append(f'<path d="M{fx-w*.011:.1f} {y-r:.1f}h{w*.022:.1f}l{-w*.011:.1f} {-w*.055:.1f}z" fill="#ffc233"/>')
    return ''.join(o)
def palm(x,b,h,c,s=1):
    f=''.join(f'<path d="M0 0Q{dx*.5:.0f} {-abs(dx)*.45-12+dy*.2:.0f} {dx} {dy}Q{dx*.5:.0f} {-abs(dx)*.12+dy*.3:.0f} 0 0"/>' for dx,dy in((-86,26),(-70,-22),(-34,-58),(30,-60),(70,-26),(88,22),(-50,56),(52,54)))
    return f'<path d="M{x} {b}q-10 {-h*.5:.0f} 6 {-h}" fill="none" stroke="{c}" stroke-width="{11*s}" stroke-linecap="round"/><g fill="{c}" transform="translate({x+6} {b-h}) scale({s})">{f}<circle r="9"/></g>'
h=(HERE/'hotel.svgpart').read_text(encoding='utf-8')+'<path d="M474 562h258v38H474z" fill="#7cc7c3"/><path d="M468 554h270v10H468z" fill="#a9dedb"/>'
stars=''.join(f'<circle{" class=tw" if i%4==0 else ""} cx="{random.randint(20,1580)}" cy="{random.randint(14,400)}" r="{random.choice((1.3,1.8,2.4))}"/>' for i in range(70))
glint=''.join(f'<path d="M{random.randint(0,900)} {y}h{random.randint(30,130)}"/>' for y in range(672,742,7) for _ in range(3))
auto='''<g class="auto" transform="translate(700 748)"><g class="roll"><ellipse cx="82" cy="104" rx="92" ry="7" fill="#0003"/><path d="M8 88V44Q12 8 52 4h52q14 2 22 22l14 30q16 4 18 32z" fill="#ffc233"/><path d="M8 52V44Q12 8 52 4h52q14 2 22 22l5 10H34q-4 8-4 16z" fill="#1c2b2e"/><path d="M36 42h40v26H36zM86 40h36l10 22H86z" fill="#fff1cf"/><path d="M8 74h150l1 10H8z" fill="#0f7a5c"/><circle cx="36" cy="90" r="15" fill="#16191a"/><circle cx="36" cy="90" r="6" fill="#aab"/><circle cx="136" cy="90" r="15" fill="#16191a"/><circle cx="136" cy="90" r="6" fill="#aab"/><circle cx="154" cy="66" r="6" fill="#fff"/></g></g>'''
kolam=lambda x,y,s,c:f'<g transform="translate({x} {y}) scale({s} {s*.3})" fill="none" stroke="{c}" stroke-width="3">'+''.join(f'<path transform="rotate({r})" d="M0 0Q26-34 0-66Q-26-34 0 0"/>' for r in range(0,360,45))+'<circle r="78"/><circle r="14"/></g>'
hero=f'''<svg class="scene" viewBox="0 0 1600 900" preserveAspectRatio="xMaxYMax slice" role="img" aria-label="Evening drawing of Amuthan Elite Rooms with lit windows, and the Murugan temple tower by the sea in the distance">
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#04252d"/><stop offset=".45" stop-color="#0d5560"/><stop offset=".68" stop-color="#c9735a"/><stop offset=".78" stop-color="#ffbd7a"/></linearGradient>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e79a6c"/><stop offset="1" stop-color="#11606b"/></linearGradient>
<linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5b3f3a"/><stop offset="1" stop-color="#231b22"/></linearGradient>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#ffe9bd"/><stop offset="1" stop-color="#d9b27a"/></linearGradient><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#a94e2c"/><stop offset="1" stop-color="#6d2c1a"/></linearGradient><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff6dc"/><stop offset="1" stop-color="#ffdf94"/></linearGradient><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff3c4" stop-opacity=".9"/><stop offset="1" stop-color="#fff3c4" stop-opacity="0"/></linearGradient><clipPath id="pc"><path d="M92 150h180v206H92z"/></clipPath></defs>
<path d="M0 0h1600v900H0z" fill="url(#sky)"/><g fill="#fff1cf">{stars}</g>
<circle cx="905" cy="130" r="92" fill="#fff1cf" opacity=".08"/><circle cx="905" cy="130" r="66" fill="#fff1cf" opacity=".12"/><circle cx="905" cy="130" r="42" fill="#fff1cf"/><circle cx="891" cy="120" r="8" fill="#f0d9a8"/><circle cx="917" cy="142" r="5" fill="#f0d9a8"/>
<g fill="#ffd2a0" opacity=".35"><path d="M0 566q120-34 250-8t260-12 220 20v14H0z"/><path d="M420 520q90-22 180-4t160-4v16H420z"/></g>
<path d="M0 664h1600v90H0z" fill="url(#sea)"/><g class="glint" stroke="#ffe2b0" stroke-width="2.5" stroke-linecap="round" opacity=".6">{glint}</g>
<path d="M480 672q80-26 330-14v20H480z" fill="#5d3b3f"/>{gop(645,668,132,7,('#8e4f45','#6b3839','#b97357'))}
<path d="M520 668v-34h72v34zM698 668v-26h84v26z" fill="#6b3839"/>
<path d="M0 742q300-34 700-12t900 0v170H0z" fill="#3c4a3c"/><path d="M0 790q400-26 1600-10v120H0z" fill="url(#road)"/>
<g stroke="#ffe2b0" stroke-width="5" stroke-dasharray="52 40" opacity=".5"><path d="M0 856h1600"/></g>
{palm(70,800,190,'#0b3133',.9)}{palm(170,790,130,'#0f3d3e',.7)}{palm(862,790,300,'#0b3133',1.15)}
<g id="hotel" transform="translate(850 150) scale(1.08)">{h}</g>
{palm(1572,800,250,'#0b3133',1)}{kolam(1230,826,.9,'#fff1cf')}{auto}</svg>'''
boat=lambda x,y,s,c:f'<g transform="translate({x} {y}) scale({s})"><path d="M-70 0q70 34 146-12q-14 40-40 42h-70q-28-4-36-30z" fill="{c}"/><path d="M-70 0q70 34 146-12l-3 9q-70 40-138 13z" fill="#ffc233"/><path d="M0 14V-60l44 52z" fill="#fff6e4"/><path d="M0 18V-66" stroke="#4f1d10" stroke-width="4"/></g>'
temple=f'''<svg class="tscene" viewBox="0 0 900 640" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Drawing of the Thiruchendur Murugan temple tower beside the sea at sunrise">
<defs><linearGradient id="d" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#f7a35c"/><stop offset=".7" stop-color="#ffe3ae"/></linearGradient><linearGradient id="s2" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#58a69f"/><stop offset="1" stop-color="#0d5560"/></linearGradient></defs>
<path d="M0 0h900v640H0z" fill="url(#d)"/><circle cx="640" cy="400" r="150" fill="#fff3cf" opacity=".4"/><circle cx="640" cy="400" r="100" fill="#fff3cf"/>
<g fill="none" stroke="#8a3b22" stroke-width="4" stroke-linecap="round"><path d="M560 170q12-14 24 0q12-14 24 0M640 220q9-11 18 0q9-11 18 0M500 240q8-9 16 0q8-9 16 0"/></g>
<path d="M0 430h900v210H0z" fill="url(#s2)"/><g class="glint" stroke="#fff3cf" stroke-width="4" stroke-linecap="round" opacity=".75"><path d="M560 452h160M586 470h120M540 490h180M600 510h100M572 532h150M760 480h60M480 520h40"/></g>
{boat(700,540,.8,'#8a3b22')}{boat(820,476,.45,'#0a4a52')}
<path d="M0 470q240-34 430 40t150 130H0z" fill="#e8c183"/><path d="M0 520q220-20 360 50t120 70H0z" fill="#d6a562"/>
<path d="M30 486v-96h120v96zM330 486v-70h110v78z" fill="#e9cf9f"/><path d="M22 392h136v-12H22zM322 418h126v-12H322z" fill="#8a3b22"/><path d="M52 486v-50h16v50zM84 486v-50h16v50zM116 486v-50h16v50zM352 488v-40h16v40zM386 490v-42h16v42z" fill="#8a3b22"/>
{gop(240,492,230,9,('#fbe8c4','#e6c48c','#b8693f'),'#0a4a52')}
{palm(36,560,170,'#0a4a52',.9)}{palm(470,560,130,'#0a4a52',.7)}</svg>'''
ic={'ac':'<path d="M3 5h18v7H3zM6 9h12M7 15q2 2 0 5M12 15q2 2 0 5M17 15q2 2 0 5"/>','wifi':'<path d="M2 9q10-9 20 0M5.500 13q6.500-6 13 0M9 16.500q3-2.500 6 0"/><circle cx="12" cy="20" r=".8"/>','park':'<path d="M4 3h16v18H4zM10 17V7h3a3 3 0 0 1 0 6h-3"/>','bath':'<path d="M3 12h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 12V6a2.500 2.500 0 0 1 5 0M7 19v2M17 19v2"/>','tv':'<path d="M3 5h18v12H3zM8 21h8"/>','wash':'<path d="M4 3h16v18H4zM4 7h16"/><circle cx="12" cy="14" r="4"/>','van':'<path d="M2 7h13l5 5v5H2zM15 7v5h5M8 7v5H2"/><circle cx="7" cy="18" r="2"/><circle cx="16" cy="18" r="2"/>','cook':'<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2 10h20M8 6q2-2 0-4M13 6q2-2 0-4"/>'}
has=[('ac','Air conditioning','Cool rooms after a day in the sun'),('wifi','Free Wi-Fi','Throughout the property'),('park','Free parking','For guests who drive'),('bath','Private bathroom','In the rooms'),('tv','Flat-screen TV','In the rooms'),('wash','Laundry service','Ask at the front desk'),('van','Airport shuttle','Arrange it before you travel'),('cook','Kitchen','In some rooms, ask when you book')]
hasH=''.join(f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{ic[a]}</svg><span><b>{b}</b>{c}</span></li>' for a,b,c in has)
faq=[('What time can I check in and check out?','Check-in starts at 12 PM and check-out is by 11 AM.'),('How do I pay?','You pay at the hotel. This website does not take card or bank details.'),('Is my booking confirmed at once?','Your room is held as soon as you book. The hotel then contacts you to confirm.'),('Can I get food at the hotel?','There is no restaurant and breakfast is not served, so plan your meals in town.'),('Can I bring a pet or smoke?','No. The lodge is smoke-free and pets are not allowed.'),('Is there step-free access?','The building is not listed as wheelchair accessible. Please call us before you book.')]
faqH=''.join(f'<details{" open" if i==0 else ""}><summary>{q}</summary><p>{a}</p></details>' for i,(q,a) in enumerate(faq))
t=(HERE/'page.html').read_text(encoding='utf-8')
for k,v in dict(HERO=hero,TEMPLE=temple,HAS=hasH,FAQ=faqH).items(): t=t.replace('{{'+k+'}}',v)
(HERE.parent/'public/index.html').write_text(t,encoding='utf-8'); 
a=(HERE/'admin.html').read_text(encoding='utf-8').replace('{{HERO}}',hero); (HERE.parent/'public/admin.html').write_text(a,encoding='utf-8'); print(len(t),len(a))
