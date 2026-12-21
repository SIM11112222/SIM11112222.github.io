#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
IndexNow 즉시 색인 요청 스크립트 (Bing·Naver·Yandex 등 IndexNow 참여 검색엔진)
==============================================================================
사이트를 배포한 뒤 URL을 IndexNow 참여 엔진에 바로 알려 줍니다.

준비:
  1) 도메인 루트에 `{key}.txt` 파일이 공개되어야 합니다. 파일 내용은 key 문자열 하나.
     이 스크립트의 --write-key 로 사이트 폴더에 만들 수 있습니다.
     예) python3 ping_indexnow.py --write-key --key 8f3c1a2b9d4e5f60718293a4b5c6d7e8
  2) 사이트를 다시 배포한 뒤 실행합니다.

사용 예:
  # 사이트맵의 모든 URL (기본: 이 파일이 있는 폴더의 sitemap.xml)
  python3 ping_indexnow.py --key 8f3c1a2b9d4e5f60718293a4b5c6d7e8 --base-url https://incheonsalon.kr --all

  # 특정 URL만
  python3 ping_indexnow.py --key ... --base-url https://incheonsalon.kr --urls https://incheonsalon.kr/ https://incheonsalon.kr/gu/yeonsu/

  # 실제 전송 없이 payload 확인
  python3 ping_indexnow.py --key ... --base-url https://incheonsalon.kr --all --dry-run

참고: IndexNow는 보통 `https://api.indexnow.org/indexnow` 로 보내면 Bing 등 참여 엔진에 전달됩니다.
Naver Search Advisor는 사이트 소유 확인 후 자체 색인 요청/IndexNow 안내를 따르세요. (엔진 정책은 바뀔 수 있음)
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_ENDPOINT = "https://api.indexnow.org/indexnow"
KEY_RE = re.compile(r"^[A-Za-z0-9\-]{8,128}$")


def read_sitemap_urls(sitemap_path):
    urls = []
    if not sitemap_path.exists():
        return urls
    try:
        tree = ET.parse(sitemap_path)
        root = tree.getroot()
        for el in root.iter():
            if el.tag.endswith("loc") and el.text:
                urls.append(el.text.strip())
    except Exception as e:  # noqa: BLE001
        print(f"[warn] sitemap 파싱 실패: {e}", file=sys.stderr)
    return [u for u in urls if u]


def chunked(seq, size):
    for i in range(0, len(seq), size):
        yield seq[i:i + size]


def main():
    ap = argparse.ArgumentParser(description="IndexNow 즉시 색인 요청")
    ap.add_argument("--key", default="", help="IndexNow 키 (8~128자 영문/숫자/-)")
    ap.add_argument("--base-url", default="", help="사이트 URL (예: https://incheonsalon.kr)")
    ap.add_argument("--host", default="", help="호스트만 지정 (예: incheonsalon.kr). --base-url 대신 사용 가능")
    ap.add_argument("--endpoint", default=DEFAULT_ENDPOINT, help=f"IndexNow 엔드포인트 (기본 {DEFAULT_ENDPOINT})")
    ap.add_argument("--sitemap", default="", help="sitemap.xml 경로 (기본: 이 스크립트 옆 sitemap.xml)")
    ap.add_argument("--all", action="store_true", help="sitemap.xml의 모든 URL 전송")
    ap.add_argument("--urls", nargs="*", default=[], help="전송할 URL 목록")
    ap.add_argument("--limit", type=int, default=0, help="앞에서 N개만 전송")
    ap.add_argument("--write-key", action="store_true", help="사이트 폴더에 {key}.txt 파일 생성 후 종료")
    ap.add_argument("--dry-run", action="store_true", help="전송하지 않고 요청 내용만 출력")
    ap.add_argument("--timeout", type=float, default=15.0)
    args = ap.parse_args()

    base = args.base_url.strip().rstrip("/")
    if base and not base.startswith("http"):
        base = "https://" + base
    host = args.host.strip()
    if not host and base:
        host = urllib.parse.urlparse(base).netloc
    if not host:
        print("오류: --base-url 또는 --host 를 지정하세요.", file=sys.stderr)
        return 2
    if not base:
        base = "https://" + host

    if args.write_key:
        if not args.key:
            print("오류: --write-key 에는 --key 가 필요합니다.", file=sys.stderr)
            return 2
        if not KEY_RE.match(args.key):
            print("오류: key는 8~128자의 영문/숫자/- 여야 합니다.", file=sys.stderr)
            return 2
        target = HERE / f"{args.key}.txt"
        target.write_text(args.key + "\n", encoding="utf-8")
        print(f"[ok] 키 파일 생성: {target}")
        print(f"     배포 후 {base}/{args.key}.txt 로 접근되는지 확인하세요.")
        return 0

    if not args.key:
        print("오류: --key 가 필요합니다.", file=sys.stderr)
        return 2
    if not KEY_RE.match(args.key):
        print("오류: key는 8~128자의 영문/숫자/- 여야 합니다.", file=sys.stderr)
        return 2

    urls = list(args.urls)
    if args.all or not urls:
        sitemap = Path(args.sitemap) if args.sitemap else HERE / "sitemap.xml"
        urls.extend(read_sitemap_urls(sitemap))
    # 같은 호스트 URL만, 중복 제거
    norm_urls = []
    seen = set()
    skipped = 0
    for u in urls:
        if not u.startswith(("http://", "https://")):
            continue
        netloc = urllib.parse.urlparse(u).netloc
        if netloc != host:
            skipped += 1
            if skipped <= 3:
                print(f"[skip] 호스트 불일치: {u}", file=sys.stderr)
            continue
        if u in seen:
            continue
        seen.add(u)
        norm_urls.append(u)
    if skipped > 3:
        print(f"[skip] 호스트 불일치 URL 총 {skipped}개 건너뜀 (sitemap의 도메인과 --base-url이 같은지 확인하세요)", file=sys.stderr)
    if args.limit and args.limit > 0:
        norm_urls = norm_urls[: args.limit]
    if not norm_urls:
        print("전송할 URL이 없습니다. --urls 또는 --all 과 sitemap.xml 을 확인하세요.", file=sys.stderr)
        return 1

    key_location = f"{base}/{args.key}.txt"
    print(f"[info] host={host} · urls={len(norm_urls)} · endpoint={args.endpoint}")
    print(f"[info] keyLocation={key_location}")
    ok = 0
    for batch in chunked(norm_urls, 10000):
        payload = {"host": host, "key": args.key, "keyLocation": key_location, "urlList": batch}
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        if args.dry_run:
            print("[dry-run] POST", args.endpoint, "bytes", len(body))
            print(json.dumps({"host": host, "key": args.key, "keyLocation": key_location, "urlList": batch[:3]},
                             ensure_ascii=False, indent=1))
            if len(batch) > 3:
                print(f"... 외 {len(batch) - 3}개 URL")
            ok += len(batch)
            continue
        req = urllib.request.Request(
            args.endpoint, data=body, method="POST",
            headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": "incheon-salon-guide-indexnow/1.0"},
        )
        try:
            with urllib.request.urlopen(req, timeout=args.timeout) as r:
                status = r.status
                resp = r.read().decode("utf-8", errors="ignore")[:300]
                print(f"[sent] {len(batch)} URLs → HTTP {status} {resp}")
                if status in (200, 202):
                    ok += len(batch)
        except urllib.error.HTTPError as e:
            print(f"[error] HTTP {e.code}: {e.read().decode('utf-8', errors='ignore')[:300]}", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"[error] {e}", file=sys.stderr)
    print(f"[done] {'검증(전송 안 함)' if args.dry_run else '전송'} {ok}/{len(norm_urls)} URLs")
    return 0 if ok == len(norm_urls) else 1


if __name__ == "__main__":
    sys.exit(main())
