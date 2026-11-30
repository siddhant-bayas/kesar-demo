"""Build the six-page Kesar presentation. Run: python3 presentation/build_presentation.py."""
from pathlib import Path
import struct

from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

HERE = Path(__file__).resolve().parent
ASSETS = HERE / 'assets'
OUT = HERE / 'presentation.pdf'
W, H = 1280, 720
CREAM, WINE, GOLD = '#FFF9F0', '#4D102A', '#FFBC25'
INK, MUTED, PINK, RULE = '#412332', '#7C626B', '#F4DFE5', '#DBC9CC'
FONT_DIR = Path('/usr/share/fonts/google-noto')
for name, filename in [('Sans', 'NotoSans-Regular.ttf'), ('Bold', 'NotoSans-Bold.ttf'),
                       ('Serif', 'NotoSerif-Regular.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / filename)))


def block(c, x, top, width, height, color):
    c.setFillColor(HexColor(color))
    c.rect(x, H-top-height, width, height, fill=1, stroke=0)


def txt(c, text, x, top, size=22, font='Sans', color=INK, leading=None):
    """Top coordinates refer to a consistent font baseline offset."""
    c.setFillColor(HexColor(color))
    c.setFont(font, size)
    for i, value in enumerate(text.split('\n')):
        assert pdfmetrics.stringWidth(value, font, size) <= W-x-40, (text, x, size)
        c.drawString(x, H-top-size-i*(leading or size*1.22), value)


def rule(c, x, top, width, color=RULE):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(.8)
    c.line(x, H-top, x+width, H-top)


def art(c, filename, x, top, width, height, cover=False):
    source = ASSETS / filename
    with source.open('rb') as stream:
        header = stream.read(24)
    iw, ih = struct.unpack('>II', header[16:24])
    scale = (max if cover else min)(width/iw, height/ih)
    dw, dh = iw*scale, ih*scale
    c.saveState()
    p = c.beginPath()
    p.rect(x, H-top-height, width, height)
    c.clipPath(p, stroke=0)
    c.drawImage(ImageReader(str(source)), x+(width-dw)/2,
                H-top-height+(height-dh)/2, dw, dh, mask='auto')
    c.restoreState()


def base(c, section, number, bg=CREAM, dark=False):
    block(c, 0, 0, W, H, bg)
    fg = CREAM if dark else WINE
    txt(c, 'kesar.', 64, 30, 24, 'Serif', fg)
    txt(c, section.upper(), 206, 39, 12, 'Bold', GOLD if dark else MUTED)
    txt(c, f'{number:02d} / 05', 1138, 650, 14, 'Sans', fg)


def cover(c):
    block(c, 0, 0, W, H, CREAM)
    block(c, 790, 0, 490, H, GOLD)
    txt(c, 'MEET OVER SOMETHING YOU ENJOY', 64, 49, 13, 'Bold', WINE)
    txt(c, 'kesar.', 55, 135, 162, 'Serif', WINE)
    txt(c, 'A first plan.\nA real connection.', 66, 360, 41, 'Serif', WINE, 53)
    txt(c, 'Small-group activities in Pune,\nwith AI to help you find your place.', 68, 510, 23, color=MUTED, leading=32)
    art(c, 'mascot-welcome.png', 840, 155, 382, 425)
    txt(c, 'PRODUCT PRESENTATION', 68, 657, 12, 'Bold', MUTED)
    txt(c, 'PUNE, INDIA', 1050, 657, 12, 'Bold', WINE)
    c.showPage()


def problem(c):
    base(c, 'The problem', 1)
    txt(c, 'Making the first\nplan is hard', 64, 114, 58, 'Serif', WINE, 67)
    txt(c, 'What should we do? Will I feel comfortable?\nHow do we stay in touch afterwards?', 68, 280, 24, color=MUTED, leading=35)
    art(c, 'sketch-walk.png', 813, 112, 403, 302, cover=True)
    txt(c, 'Activity imagery from the prototype', 815, 424, 11, color=MUTED)
    txt(c, 'One afternoon with Kesar', 64, 391, 26, 'Serif', WINE)
    rule(c, 64, 455, 1152)
    for x, num, title, body in [
        (64, '01', 'Find an activity', 'Describe your mood or filter\nby time, price and interest.'),
        (460, '02', 'Reserve and show up', 'Read the venue and access notes.\nReserve a place, then check in.'),
        (856, '03', 'Choose to reconnect', 'A private conversation opens\nwhen both people choose it.'),
    ]:
        txt(c, num, x, 479, 15, 'Bold', MUTED)
        txt(c, title, x, 513, 24, 'Bold', WINE)
        txt(c, body, x, 557, 20, color=MUTED, leading=29)
    c.showPage()


def recommendation(c):
    base(c, 'Recommendation', 2)
    txt(c, 'A recommendation\nyou can rely on', 64, 110, 54, 'Serif', WINE, 65)
    txt(c, 'Picks link to real catalog entries.\nYou inspect the details before reserving.', 68, 263, 23, color=MUTED, leading=33)
    txt(c, '“Something creative,\nquiet and affordable.”', 817, 138, 30, 'Serif', WINE, 42)
    txt(c, 'An example request to Ask Kesar', 819, 244, 14, color=MUTED)
    rule(c, 64, 365, 1152)
    txt(c, 'How the AI works', 64, 390, 25, 'Bold', WINE)
    txt(c, 'Recommendation signals', 64, 429, 17, color=MUTED)
    for top, title, body in [
        (391, 'The conversation', 'The model uses your request and visible event details\nto explain its picks. The server validates returned event IDs.'),
        (482, 'Your preferences', 'Interest tags, saved events and check-ins influence\nthe separate “Picked for you” ranking.'),
        (573, 'A fallback planner', 'If the model is unavailable, an on-device activity\nclassifier helps rank the catalog.'),
    ]:
        txt(c, title, 470, top, 20, 'Bold', WINE)
        txt(c, body, 470, top+32, 18, color=MUTED, leading=26)
    txt(c, 'Model requests send conversation and event context to the configured AI provider.', 64, 659, 12, color=MUTED)
    c.showPage()


def consent(c):
    base(c, 'Consent and visibility', 3, WINE, True)
    txt(c, 'A connection\ntakes two yeses', 64, 117, 56, 'Serif', CREAM, 67)
    art(c, 'mascot-consent.png', 177, 322, 245, 274)
    for top, title, body in [
        (139, 'Your profile, your choice', 'People discovery is opt-in.\nA mutual prompt like opens a chat.'),
        (288, 'Access follows participation', 'Reservation opens event chat.\nCheck-in opens the shared gallery.'),
        (437, 'Follow-up stays mutual', 'Event signals stay private until both people\nchoose the same connection type.\nMembers can block a connection.'),
    ]:
        txt(c, title, 678, top, 24, 'Bold', GOLD)
        txt(c, body, 678, top+44, 21, color=CREAM, leading=31)
        rule(c, 678, top+126, 538, '#854B60')
    txt(c, 'Adults use live social features. Ages 13–17 explore curated samples. Database policies enforce access.', 64, 659, 13, color='#E3C4CE')
    c.showPage()


def scalable(c):
    base(c, 'Technology', 4, PINK)
    txt(c, 'What makes\nit scalable', 64, 117, 61, 'Serif', WINE, 73)
    txt(c, 'One product across devices.\nShared rules behind every event.', 68, 307, 25, color=MUTED, leading=37)
    txt(c, 'Tech stack', 68, 439, 17, 'Bold', WINE)
    txt(c, 'React / TypeScript / Vite\nCapacitor for Android\nSupabase / Postgres / Edge Functions', 68, 480, 20, color=WINE, leading=34)
    for top, n, title, body in [
        (134, '01', 'A shared application', 'The same React app serves web and Android,\nso product changes reach both experiences.'),
        (291, '02', 'Centralized permissions', 'Auth, database policies and private storage\nreuse membership and consent rules.'),
        (448, '03', 'Bounded AI work', 'Server functions limit request volume and\ncatalog context. Model providers are configurable.'),
    ]:
        txt(c, n, 689, top, 15, 'Bold', MUTED)
        txt(c, title, 743, top-4, 24, 'Bold', WINE)
        txt(c, body, 743, top+43, 19, color=MUTED, leading=29)
        rule(c, 689, top+126, 527, '#CEAFB9')
    txt(c, 'Next at scale: replace frequent chat polling and load-test database queries.', 68, 659, 13, color=MUTED)
    c.showPage()


def pilot_demo(c):
    base(c, 'Proposed pilot', 5)
    block(c, 756, 0, 524, H, WINE)
    txt(c, 'A small pilot\nin Pune', 64, 116, 61, 'Serif', WINE, 73)
    txt(c, 'Three small events with local hosts.\nA short private reflection after each one.', 68, 300, 24, color=MUTED, leading=34)
    for top, title, description in [
        (421, 'Show-up rate', 'Check-ins per confirmed reservation'),
        (491, 'Mutual follow-up', 'Attendees who make a mutual connection'),
        (561, 'Comfort and access', 'What felt comfortable and what needs work'),
    ]:
        txt(c, title, 68, top, 20, 'Bold', WINE)
        txt(c, description, 68, top+29, 18, color=MUTED)
    txt(c, 'Live demo', 815, 116, 47, 'Serif', CREAM)
    art(c, 'mascot-demo.png', 1064, 215, 140, 140)
    txt(c, 'Find a plan.\nCheck in.\nChoose to reconnect.', 818, 230, 24, color=CREAM, leading=43)
    txt(c, 'Use two adult accounts to show\nhow a mutual choice opens chat.', 818, 407, 20, color='#E3C4CE', leading=30)
    txt(c, 'Open Kesar', 818, 519, 29, 'Bold', GOLD)
    rule(c, 818, 564, 198, '#FFBC25')
    txt(c, 'siddhant-bayas.github.io/\nkesar-events-demo', 818, 587, 17, color=CREAM, leading=25)
    c.linkURL('https://siddhant-bayas.github.io/kesar-events-demo/', (810, 79, 1215, 204), relative=0)
    txt(c, '05 / 05', 1138, 650, 14, color=CREAM)
    c.showPage()


def build():
    c = canvas.Canvas(str(OUT), pagesize=(W, H), pageCompression=1)
    c.setTitle('Kesar | A first plan, a real connection')
    c.setAuthor('Kesar')
    c.setSubject('Product, recommendations, consent, technology and a proposed Pune pilot')
    for page in (cover, problem, recommendation, consent, scalable, pilot_demo):
        page(c)
    c.save()


if __name__ == '__main__':
    build()
