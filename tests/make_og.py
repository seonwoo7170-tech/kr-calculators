from PIL import Image, ImageDraw, ImageFont

W, H = 1200, 630
FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"

img = Image.new("RGB", (W, H), "#2454e6")
d = ImageDraw.Draw(img)

# 대각선 그라데이션 배경
for y in range(H):
    for_x = y / (H - 1)
    for x in range(0, W, 4):
        t = (x / W) * 0.55 + for_x * 0.45
        r = int(20 + (63 - 20) * t)
        g = int(56 + (119 - 56) * t)
        b = int(190 + (255 - 190) * t)
        d.rectangle([x, y, x + 4, y], fill=(r, g, b))

# 장식 원
overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
od = ImageDraw.Draw(overlay)
od.ellipse([860, -180, 1460, 420], fill=(255, 255, 255, 18))
od.ellipse([-160, 430, 340, 930], fill=(255, 255, 255, 14))
img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
d = ImageDraw.Draw(img)

def font(size):
    return ImageFont.truetype(FONT, size)

# 상단 브랜드
d.text((80, 66), "실무 계산기 · KR CALCULATORS", font=font(26), fill=(214, 226, 255))

# 메인 타이틀 (굵게 보이도록 stroke)
d.text((78, 150), "주휴수당 계산기", font=font(104), fill="#ffffff", stroke_width=2, stroke_fill="#ffffff")

# 서브 카피
d.text((82, 292), "시급과 주 소정근로시간만 넣으면", font=font(40), fill=(228, 236, 255))
d.text((82, 346), "주휴시간 · 주휴수당이 바로 나옵니다", font=font(40), fill=(228, 236, 255))

# 결과 예시 카드
d.rounded_rectangle([80, 434, 700, 560], radius=24, fill=(255, 255, 255))
d.text((112, 456), "시급 10,000원 · 주 20시간 · 개근", font=font(27), fill=(72, 84, 112))
d.text((112, 494), "주휴 4시간  →  40,000원", font=font(44), fill="#17379e", stroke_width=1, stroke_fill="#17379e")

# 하단 배지
d.text((80, 588), "2026년 최저시급 10,320원 · 2027년 10,700원 · 근로기준법 제55조 기준",
       font=font(23), fill=(206, 220, 252))

img.save("work/kr-calculators/assets/og-weekly-holiday-pay.png", optimize=True)
print("saved", img.size)
