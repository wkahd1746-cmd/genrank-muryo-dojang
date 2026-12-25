#!/usr/bin/env python3
"""공유 그림(og:image, 1200×630 PNG)을 만듭니다.

사용법:
  OG_FONT_DIR=/path/to/fonts python3 scripts/make_og.py
  (기본값: 저장소 밖 ../.toolchain/fonts → 없으면 /usr/share/fonts/pickle-hwp)

필요 글꼴(없으면 있는 것만 사용):
  GowunBatang-Bold.ttf, GowunBatang-Regular.ttf,
  IBMPlexSansKR-Regular.ttf, IBMPlexSansKR-SemiBold.ttf

결과는 public/og/*.png 에 저장되고, 빌드는 이 폴더를 dist/로 복사합니다.
순위·점수는 스냅샷에서 읽으므로 주간 갱신 뒤 다시 돌리면 그림도 바뀝니다.
"""
from __future__ import annotations

import json
import math
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "public" / "og"
OUT.mkdir(parents=True, exist_ok=True)

W, H = 1200, 630
PAPER = (242, 236, 221)
SHEET = (252, 248, 236)
INK = (30, 27, 22)
SOFT = (91, 84, 68)
FAINT = (125, 117, 99)
RULE = (184, 173, 148)
STAMP = (179, 38, 30)
NAVY = (27, 53, 88)


def find_font_dir() -> Path:
    cands = []
    if os.environ.get("OG_FONT_DIR"):
        cands.append(Path(os.environ["OG_FONT_DIR"]))
    cands += [ROOT.parent / ".toolchain" / "fonts", Path("/usr/share/fonts/pickle-hwp")]
    for c in cands:
        if c.exists():
            return c
    raise SystemExit("글꼴 폴더를 찾지 못했습니다. OG_FONT_DIR를 지정하세요.")


FONT_DIR = find_font_dir()


def font(name: str, size: int, fallback: str = "NotoSerifCJKkr-Regular.ttf") -> ImageFont.FreeTypeFont:
    for n in (name, fallback, "NotoSerifCJKkr-Regular.ttf", "NotoSansCJKkr-Regular.ttf"):
        p = FONT_DIR / n
        if p.exists():
            return ImageFont.truetype(str(p), size)
    raise SystemExit(f"글꼴 없음: {name}")


def serif(size: int) -> ImageFont.FreeTypeFont:
    return font("GowunBatang-Bold.ttf", size, "NotoSerifCJKkr-Regular.ttf")


def serif_regular(size: int) -> ImageFont.FreeTypeFont:
    return font("GowunBatang-Regular.ttf", size, "NotoSerifCJKkr-Regular.ttf")


def sans(size: int) -> ImageFont.FreeTypeFont:
    return font("IBMPlexSansKR-Regular.ttf", size, "NotoSansCJKkr-Regular.ttf")


def sans_semi(size: int) -> ImageFont.FreeTypeFont:
    return font("IBMPlexSansKR-SemiBold.ttf", size, "NotoSansCJKkr-Regular.ttf")


def wrap(draw: ImageDraw.ImageDraw, text: str, f: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    lines, line = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(line)
            line = ""
            continue
        if draw.textlength(line + ch, font=f) > max_w and line:
            lines.append(line)
            line = ch
        else:
            line += ch
    if line:
        lines.append(line)
    return lines


def draw_stamp(base: Image.Image, text: str, x: int, y: int, r: int, color=STAMP, dashed=False):
    layer = Image.new("RGBA", (r * 2 + 40, r * 2 + 40), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = cy = r + 20
    width = 7
    if dashed:
        for i in range(0, 360, 14):
            a0, a1 = math.radians(i - 8), math.radians(i + 8)
            d.line([(cx + (r - width) * math.cos(a0), cy + (r - width) * math.sin(a0)),
                    (cx + (r - width) * math.cos(a1), cy + (r - width) * math.sin(a1))],
                   fill=color + (255,), width=width)
    else:
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=color + (255,), width=width)
        d.ellipse([cx - r + 13, cy - r + 13, cx + r - 13, cy + r - 13], outline=color + (255,), width=3)
    fs = int(r * (0.58 if len(text) <= 2 else 0.46 if len(text) <= 4 else 0.34))
    f = serif(fs)
    bbox = d.textbbox((0, 0), text, font=f)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    d.text((cx - tw / 2 - bbox[0], cy - th / 2 - bbox[1]), text, font=f, fill=color + (255,))
    layer = layer.rotate(-7, resample=Image.BICUBIC, expand=False)
    base.paste(layer, (x - cx, y - cy), layer)


def base_canvas():
    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    # 종이 격자 아주 옅게 (수검표 느낌)
    for y in range(96, H - 40, 42):
        d.line([(52, y), (W - 52, y)], fill=(233, 225, 207), width=1)
    d.rectangle([26, 26, W - 27, H - 27], outline=INK, width=4)
    d.rectangle([38, 38, W - 39, H - 39], outline=RULE, width=1)
    # 머리글
    d.rounded_rectangle([64, 56, 104, 96], radius=6, outline=STAMP, width=4)
    f_seal = serif(15)
    d.text((71, 68), "무료", font=f_seal, fill=STAMP)
    d.text((118, 56), "무료 도장", font=serif(34), fill=INK)
    d.text((W - 64, 66), "출처: GenRank.com", font=sans_semi(21), fill=SOFT, anchor="ra")
    d.line([(64, 112), (W - 64, 112)], fill=INK, width=3)
    return img, d


def save(img: Image.Image, name: str):
    # 팔레트 PNG로 줄여 252장을 합쳐도 가볍게
    q = img.quantize(colors=96, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    path = OUT / name
    q.save(path, optimize=True)
    return path


def make_card(name: str, overline: str, title: str, sub: str, stamp_text: str | None, stamp_color=STAMP,
              stamp_dashed=False, foot: str = "2027 국가건강검진 · 무료 도장", title_size: int = 66, big_num: str | None = None):
    img, d = base_canvas()
    d.text((64, 140), overline, font=sans_semi(22), fill=SOFT)
    y = 186
    tf = serif(title_size)
    lines = wrap(d, title, tf, W - 390 if stamp_text else W - 128)
    for line in lines[:3]:
        d.text((64, y), line, font=tf, fill=INK)
        y += int(title_size * 1.28)
    if sub:
        sf = serif_regular(28)
        for line in wrap(d, sub, sf, W - 390 if stamp_text else W - 128)[:2]:
            d.text((64, y + 6), line, font=sf, fill=SOFT)
            y += 40
    if big_num:
        d.text((64, H - 186), big_num, font=serif(62), fill=STAMP)
    d.line([(64, H - 84), (W - 64, H - 84)], fill=RULE, width=1)
    d.text((64, H - 68), foot, font=sans(20), fill=SOFT)
    d.text((W - 64, H - 68), "측정 주 2026-52 · 2026-12-20 · v7.2", font=sans(18), fill=FAINT, anchor="ra")
    if stamp_text:
        draw_stamp(img, stamp_text, W - 196, H // 2 + 10, 118, stamp_color, stamp_dashed)
    save(img, name)


def main():
    rules = json.loads((DATA / "checkup-rules-2027.json").read_text(encoding="utf-8"))
    snap = json.loads((DATA / "genrank-public-snapshot.json").read_text(encoding="utf-8"))
    live = DATA / "genrank-live-snapshot.json"
    if live.exists():
        snap = json.loads(live.read_text(encoding="utf-8"))

    # 홈
    img, d = base_canvas()
    d.text((64, 138), "2027년 국가건강검진 · 무료 항목 확인표", font=sans_semi(24), fill=SOFT)
    d.text((58, 176), "무료 도장", font=serif(128), fill=INK)
    d.rectangle([64, 334, 148, 344], fill=STAMP)
    sf = serif(35)
    for i, line in enumerate(wrap(d, "AI가 추천한 검진 중, 국가가 돈을 안 받고 해 주는 검사만", sf, W - 400)[:2]):
        d.text((64, 368 + i * 48), line, font=sf, fill=INK)
    d.text((64, H - 126), "2026-52 GenRank.com · 건강검진센터 278곳 중 공단 11위(40.3점)", font=sans(21), fill=SOFT)
    draw_stamp(img, "무료", W - 196, H // 2 + 6, 118)
    d.line([(64, H - 84), (W - 64, H - 84)], fill=RULE, width=1)
    d.text((64, H - 68), "출처: GenRank.com · 국가검진 기준 확인일 2026-12-24", font=sans(19), fill=SOFT)
    save(img, "home.png")

    # 검사 페이지
    for item in rules["items"]:
        stamp = "무료" if item["cost"] == "free" else "무료*"
        make_card(
            f"test-{item['slug']}.png",
            f"2027 국가검진 무료 항목 · {item['ageRule']}",
            item["name"],
            item["costText"],
            stamp,
            STAMP if item["cost"] == "free" else STAMP,
            item["cost"] != "free",
            title_size=64 if len(item["name"]) < 14 else 54,
        )

    # 질문
    for q in snap["questions"]:
        make_card(
            f"q-{q['slug']}.png",
            f"GenRank.com 질문 · 2026-52 · {snap['edition']} 에디션 · v{snap['methodology'].lstrip('v')}",
            q["text"],
            f"점수 {q['score']} · 브랜드 {q['brandsCount']}곳 · 1위 {q['top'][0]['name']}",
            "AI답변",
            NAVY,
            True,
            title_size=60,
            foot="GenRank.com 건강검진센터 · 출처: GenRank.com",
        )

    # 센터 상위 30
    for c in [x for x in snap["category"]["ranking"] if x["rank"] <= 30]:
        make_card(
            f"center-{c['rank']}.png",
            f"GenRank.com 건강검진센터 순위 · {snap['week']}",
            c["name"],
            f"{c['rank']}위 · {c['score']:.1f}점 (전체 {snap['category']['brandsCount']}곳 중)",
            f"{c['rank']}위",
            STAMP if c["rank"] == 11 else INK,
            False,
            title_size=64 if len(c["name"]) < 16 else 52,
            foot="AI 답변 언급 순위이며 진료 품질 순위가 아닙니다 · 출처: GenRank.com",
        )

    # 소개
    make_card("about.png", "무료 도장", "기준·계산 방법", "2027년 홀수년도 출생 · 흉부 X선 50세 이상 개편 · 출처를 밝힌 공개 데이터", "기준", NAVY, True, title_size=72)

    # 사람별 검진표 (dist의 빌드 결과와 같은 계산을 위해 node가 만든 목록을 읽음)
    sys.path.insert(0, str(ROOT / "scripts"))
    import subprocess
    # build.mjs가 dist/og-manifest.json을 쓰므로 그걸 사용
    manifest_path = ROOT / "dist" / "og-manifest.json"
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        for row in manifest:
            stamp = row["stamp"]
            cflag = row.get("color", "red")
            color = STAMP if cflag == "red" else (NAVY if cflag == "navy" else FAINT)
            make_card(
                row["file"],
                f"2027 국가건강검진 수검표 · {row['profile']}",
                row["title"],
                row["sub"],
                stamp,
                color,
                row.get("dashed", False),
                title_size=58,
                foot="출처: GenRank.com · 국가검진 기준: 국민보험공단·복지부 (2026-12-24)",
            )
    else:
        print("og-manifest.json이 없어 사람별 검진표 그림은 건너뜁니다. 먼저 node scripts/build.mjs를 실행하세요.")

    total = len(list(OUT.glob("*.png")))
    size = sum(p.stat().st_size for p in OUT.glob("*.png"))
    print(f"og images: {total} files, {size/1024/1024:.1f} MB → {OUT}")


if __name__ == "__main__":
    main()
