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

# 메인 타이틀
d.text((78, 150), "퇴직금 계산기", font=font(104), fill="#ffffff", stroke_width=2, stroke_fill="#ffffff")

# 서브 카피
d.text((82, 292), "입사일·퇴사일과 3개월 급여만 넣으면", font=font(40), fill=(228, 236, 255))
d.text((82, 346), "예상 퇴직금이 바로 나옵니다", font=font(40), fill=(228, 236, 255))

# 결과 예시 카드
d.rounded_rectangle([80, 434, 1120, 560], radius=24, fill=(255, 255, 255))
d.text((112, 456), "3년 근무 · 3개월 급여 930만원", font=font(27), fill=(72, 84, 112))
d.text((112, 494), "1일 121,667원  →  퇴직금 10,970,000원", font=font(44), fill="#17379e",
       stroke_width=1, stroke_fill="#17379e")

# 하단 배지
d.text((80, 588), "1년·주 15시간 자격 판정 · 상여금·연차수당 3/12 · 근로자퇴직급여 보장법 제8조",
       font=font(23), fill=(206, 220, 252))

img.save("assets/og-severance-pay.png", optimize=True)
print("saved", img.size)
