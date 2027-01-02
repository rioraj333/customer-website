"""Builds public/index.html from page.html. Run: python3 design/build.py"""
from pathlib import Path
HERE=Path(__file__).parent
ic={'ac':'<path d="M3 5h18v7H3zM6 9h12M7 15q2 2 0 5M12 15q2 2 0 5M17 15q2 2 0 5"/>','wifi':'<path d="M2 9q10-9 20 0M5.500 13q6.500-6 13 0M9 16.500q3-2.500 6 0"/><circle cx="12" cy="20" r=".8"/>','park':'<path d="M4 3h16v18H4zM10 17V7h3a3 3 0 0 1 0 6h-3"/>','bath':'<path d="M3 12h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM6 12V6a2.500 2.500 0 0 1 5 0M7 19v2M17 19v2"/>','tv':'<path d="M3 5h18v12H3zM8 21h8"/>','wash':'<path d="M4 3h16v18H4zM4 7h16"/><circle cx="12" cy="14" r="4"/>','van':'<path d="M2 7h13l5 5v5H2zM15 7v5h5M8 7v5H2"/><circle cx="7" cy="18" r="2"/><circle cx="16" cy="18" r="2"/>','cook':'<path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM2 10h20M8 6q2-2 0-4M13 6q2-2 0-4"/>'}
has=[('ac','Air conditioning','Cool rooms after a day in the sun'),('wifi','Free Wi-Fi','Throughout the property'),('park','Free parking','For guests who drive'),('bath','Private bathroom','In the rooms'),('tv','Flat-screen TV','In the rooms'),('wash','Laundry service','Ask at the front desk'),('van','Airport shuttle','Arrange it before you travel'),('cook','Kitchen','In some rooms, ask when you book')]
hasH=''.join(f'<li><svg viewBox="0 0 24 24" aria-hidden="true">{ic[a]}</svg><span><b>{b}</b>{c}</span></li>' for a,b,c in has)
faq=[('What time can I check in and check out?','Check-in starts at 12 PM and check-out is by 11 AM.'),('How do I pay?','You pay at the hotel. This website does not take card or bank details.'),('Is my booking confirmed at once?','Your room is held as soon as you book. The hotel then contacts you to confirm.'),('Can I get food at the hotel?','There is no restaurant and breakfast is not served, so plan your meals in town.'),('Can I bring a pet or smoke?','No. The lodge is smoke-free and pets are not allowed.'),('Is there step-free access?','The building is not listed as wheelchair accessible. Please call us before you book.')]
faqH=''.join(f'<details{" open" if i==0 else ""}><summary>{q}</summary><p>{a}</p></details>' for i,(q,a) in enumerate(faq))
t=(HERE/'page.html').read_text(encoding='utf-8')
for k,v in dict(HAS=hasH,FAQ=faqH).items(): t=t.replace('{{'+k+'}}',v)
(HERE.parent/'public/index.html').write_text(t,encoding='utf-8'); 
print(len(t))

