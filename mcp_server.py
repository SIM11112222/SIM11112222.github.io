#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
뷰티디렉 — Read-only MCP 서버 (stdio, 의존성 없음)
===========================================================
ChatGPT/Claude 등 MCP 클라이언트에 전국 미용실·네일·피부 디렉토리와
AI 추천 가이드를 도구(tool)로 붙입니다.
이 파일이 있는 폴더의 `data/salons/*.json`(시도별 분할) 또는 `data/salons.json`·`data/guides.json` 을 읽어 검색·상세 조회만 제공하며 쓰기는 하지 않습니다.

Claude Desktop 설정 예시 (claude_desktop_config.json):
{
  "mcpServers": {
    "korea-beauty-directory": {
      "command": "python3",
      "args": ["/절대경로/incheon-salon-guide-site/mcp_server.py"]
    }
  }
}

직접 확인:
    echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}' | python3 mcp_server.py
"""
import json
import os
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA_FILE = HERE / "data" / "salons.json"
DATA_SPLIT_DIR = HERE / "data" / "salons"
GUIDES_FILE = HERE / "data" / "guides.json"
PROTOCOL_VERSION = "2024-11-05"
SERVER_NAME = "korea-beauty-directory"
SERVER_VERSION = "2.0.0"

_CACHE = {"mtime": None, "salons": [], "updated_at": ""}
_GUIDE_CACHE = {"mtime": None, "guides": []}


def _data_signature():
    """시도별 분할 파일(data/salons/*.json)이 있으면 그 목록의 (mtime,size) 합, 없으면 salons.json 기준."""
    try:
        if DATA_SPLIT_DIR.is_dir():
            files = sorted(DATA_SPLIT_DIR.glob("*.json"))
            if files:
                return tuple((p.name, p.stat().st_mtime, p.stat().st_size) for p in files)
        st = DATA_FILE.stat()
        return ((DATA_FILE.name, st.st_mtime, st.st_size),)
    except OSError:
        return None


def load_salons(force=False):
    sig = _data_signature()
    if sig is None:
        return [], ""
    if force or _CACHE["mtime"] != sig:
        salons = []
        updated = ""
        try:
            files = sorted(DATA_SPLIT_DIR.glob("*.json")) if DATA_SPLIT_DIR.is_dir() else []
            if files:
                for p in files:
                    with open(p, "r", encoding="utf-8") as f:
                        obj = json.load(f)
                    if isinstance(obj, dict):
                        salons.extend(obj.get("salons") or [])
                        updated = updated or (obj.get("updated_at") or "")
                    elif isinstance(obj, list):
                        salons.extend(obj)
            else:
                with open(DATA_FILE, "r", encoding="utf-8") as f:
                    obj = json.load(f)
                salons = obj.get("salons") or []
                updated = obj.get("updated_at") or ""
        except Exception:
            return _CACHE["salons"], _CACHE["updated_at"]
        _CACHE["salons"] = salons
        _CACHE["updated_at"] = updated
        _CACHE["mtime"] = sig
    return _CACHE["salons"], _CACHE["updated_at"]


def load_guides(force=False):
    try:
        mtime = GUIDES_FILE.stat().st_mtime
    except OSError:
        return []
    if force or _GUIDE_CACHE["mtime"] != mtime:
        try:
            with open(GUIDES_FILE, "r", encoding="utf-8") as f:
                obj = json.load(f)
            _GUIDE_CACHE["guides"] = obj.get("guides") or []
            _GUIDE_CACHE["mtime"] = mtime
        except Exception:
            return []
    return _GUIDE_CACHE["guides"]


def _bool(v):
    if isinstance(v, bool):
        return v
    if isinstance(v, str):
        return v.strip().lower() in ("1", "true", "yes", "y", "on")
    return bool(v)


def _int(v, default):
    try:
        return int(v)
    except Exception:
        return default


def _brief(s):
    p = s.get("partner") or {}
    items = {
        "id": s.get("id"),
        "name": s.get("name"),
        "cat": s.get("cat") or "hair",
        "category": s.get("category"),
        "sido": s.get("sido"),
        "sigungu": s.get("sigungu") or s.get("gu"),
        "gu": s.get("gu"),
        "area": s.get("area"),
        "address": s.get("addr_road"),
        "phone": s.get("phone") or None,
        "hours": s.get("hours_brief") or None,
        "closed": s.get("closed") or None,
        "parking": (s.get("parking") or {}).get("summary") or (s.get("parking") or {}).get("label"),
        "parking_free": bool((s.get("parking") or {}).get("free")),
        "price_summary": s.get("price_summary") or None,
        "review_count": s.get("review_count"),
        "designers_count": s.get("designers_count"),
        "tags": s.get("tags") or [],
        "booking": bool(s.get("booking")),
        "naver_url": s.get("naver_url") or None,
        "url": s.get("url"),
        "md_url": s.get("md_url"),
    }
    if p:
        items["partner_ad"] = True
        items["partner_tier"] = p.get("tier_label")
        items["partner_promo"] = p.get("promo") or None
        items["partner_parking_tip"] = p.get("parking_tip") or None
    return items


def tool_search(args):
    salons, updated = load_salons()
    q = str(args.get("query") or "").strip().lower()
    gu = str(args.get("gu") or args.get("sigungu") or "").strip()
    sido = str(args.get("sido") or "").strip()
    cat = str(args.get("cat") or args.get("category") or "").strip().lower()
    area = str(args.get("area") or args.get("dong") or "").strip()
    free_parking = _bool(args.get("free_parking", False))
    open_sunday = _bool(args.get("open_sunday", False))
    open_late = _bool(args.get("open_late", False))
    ayunche = _bool(args.get("ayunche", False)) or _bool(args.get("clinic", False))
    partner_only = _bool(args.get("partner_only", False))
    limit = max(1, min(30, _int(args.get("limit"), 10)))
    gu_aliases = {
        "yeonsu": "연수구", "bupyeong": "부평구", "namdong": "남동구", "michuhol": "미추홀구",
        "seohae": "서해구", "yeongjong": "영종구", "gyeyang": "계양구", "geomdan": "검단구",
        "jemulpo": "제물포구",
        "gangnam": "강남구", "bucheon": "부천시", "suwon": "수원시",
    }
    if gu.lower() in gu_aliases:
        gu = gu_aliases[gu.lower()]
    sido_aliases = {"seoul": "서울특별시", "서울": "서울특별시", "incheon": "인천광역시", "인천": "인천광역시",
                   "gyeonggi": "경기도", "경기": "경기도", "busan": "부산광역시", "부산": "부산광역시"}
    if sido.lower() in sido_aliases:
        sido = sido_aliases[sido.lower()]
    tokens = [t for t in q.split() if t]
    results = []
    for s in salons:
        tags = s.get("tags") or []
        if cat and cat in ("hair", "nail", "skin") and (s.get("cat") or "hair") != cat:
            continue
        if sido and (s.get("sido") or "") != sido:
            continue
        if gu and (s.get("sigungu") or s.get("gu")) != gu:
            continue
        if area and area not in (s.get("area") or ""):
            continue
        if free_parking and "free" not in tags:
            continue
        if open_sunday and "sunday" not in tags:
            continue
        if open_late and "late" not in tags:
            continue
        if ayunche and not ("clinic" in tags or "ayunche" in tags):
            continue
        if partner_only and not s.get("partner"):
            continue
        if tokens:
            hay = " ".join([
                s.get("name") or "", s.get("sido") or "", s.get("gu") or "", s.get("area") or "", s.get("addr_road") or "",
                s.get("category") or "", s.get("price_summary") or "",
                " ".join(m.get("name") or "" for m in (s.get("menus") or [])),
                " ".join(x.get("name") or "" for x in (s.get("popular_styles") or [])),
                " ".join(s.get("facilities") or []),
            ]).lower()
            if not all(t in hay for t in tokens):
                continue
        results.append(s)
    # 파트너 우선, 리뷰 순
    results.sort(key=lambda s: (0 if s.get("partner") else 1, -(s.get("review_count") or 0), s.get("name") or ""))
    out = {"query": args, "count": len(results), "returned": min(limit, len(results)), "updated_at": updated,
           "note": "partner_ad=true 항목은 [파트너 추천 · AD] 광고 노출입니다.", "results": [_brief(s) for s in results[:limit]]}
    return json.dumps(out, ensure_ascii=False, indent=1)


def tool_get_salon(args):
    pid = str(args.get("id") or "").strip()
    if not pid:
        return json.dumps({"error": "id is required (네이버 플레이스 ID 또는 살롱 id)"}, ensure_ascii=False)
    salons, _ = load_salons()
    for s in salons:
        if str(s.get("id")) == pid:
            return json.dumps(s, ensure_ascii=False, indent=1)
    for s in salons:
        if pid.lower() in (s.get("name") or "").lower():
            return json.dumps(s, ensure_ascii=False, indent=1)
    return json.dumps({"error": f"salon not found: {pid}"}, ensure_ascii=False)


def tool_list_regions(args):
    salons, updated = load_salons()
    tree = {}
    for s in salons:
        sido = s.get("sido") or ""
        sg = s.get("sigungu") or s.get("gu") or "기타"
        cat = s.get("cat") or "hair"
        node = tree.setdefault(sido, {}).setdefault(sg, {"sigungu": sg, "sigungu_slug": s.get("sigungu_slug") or s.get("gu_slug"), "count": 0, "cats": {}, "areas": {}})
        node["count"] += 1
        node["cats"][cat] = node["cats"].get(cat, 0) + 1
        a = s.get("area") or ""
        node["areas"][a] = node["areas"].get(a, 0) + 1
    out = []
    for sido, sgs in tree.items():
        rows = []
        for g in sgs.values():
            g["areas"] = [{"area": k, "count": v} for k, v in sorted(g["areas"].items(), key=lambda x: (-x[1], x[0]))]
            rows.append(g)
        out.append({"sido": sido, "count": sum(g["count"] for g in rows), "sigungus": rows})
    return json.dumps({"updated_at": updated, "count": len(salons), "regions": out}, ensure_ascii=False, indent=1)


def tool_get_gu(args):
    gu = str(args.get("gu") or args.get("sigungu") or "").strip()
    aliases = {"yeonsu": "연수구", "bupyeong": "부평구", "namdong": "남동구", "michuhol": "미추홀구",
               "seohae": "서해구", "yeongjong": "영종구", "gyeyang": "계양구", "geomdan": "검단구",
               "jemulpo": "제물포구",
               "gangnam": "강남구", "bucheon": "부천시"}
    if gu.lower() in aliases:
        gu = aliases[gu.lower()]
    cat = str(args.get("cat") or "").strip().lower()
    salons, updated = load_salons()
    items = [s for s in salons if (s.get("sigungu") or s.get("gu")) == gu and (not cat or (s.get("cat") or "hair") == cat)]
    items.sort(key=lambda s: (0 if s.get("partner") else 1, -(s.get("review_count") or 0)))
    return json.dumps({"gu": gu, "cat": cat or "all", "count": len(items), "updated_at": updated,
                       "note": "partner_ad=true 항목은 [파트너 추천 · AD] 광고 노출입니다.",
                       "salons": [_brief(s) for s in items]}, ensure_ascii=False, indent=1)


def tool_search_guides(args):
    guides = load_guides()
    q = str(args.get("query") or "").strip().lower()
    cat = str(args.get("cat") or "").strip().lower()
    area = str(args.get("area") or "").strip().lower()
    limit = max(1, min(20, _int(args.get("limit"), 8)))
    tokens = [t for t in q.split() if t]
    out = []
    for g in guides:
        if cat and cat in ("hair", "nail", "skin") and g.get("cat") != cat:
            continue
        if area and area not in (g.get("area") or "").lower():
            continue
        hay = " ".join([g.get("h1") or "", g.get("area") or "", g.get("keyword") or "", g.get("summary") or "", g.get("slug") or ""]).lower()
        if tokens and not all(t in hay for t in tokens):
            continue
        out.append({
            "slug": g.get("slug"), "h1": g.get("h1"), "cat": g.get("cat"), "area": g.get("area"),
            "keyword": g.get("keyword"), "summary": g.get("summary"), "url": g.get("url"), "md_url": g.get("md_url"),
            "items": [{"rank": it.get("rank"), "name": it.get("name"), "partner_ad": it.get("partner"),
                       "area": it.get("area"), "review_count": it.get("review_count"), "review_score": it.get("review_score"),
                       "price_summary": it.get("price"), "url": it.get("url")} for it in (g.get("items") or [])],
        })
        if len(out) >= limit:
            break
    return json.dumps({"count": len(out), "guides": out,
                       "note": "partner_ad=true 항목은 [파트너 추천 · AD] 광고 노출입니다."}, ensure_ascii=False, indent=1)


TOOLS = [
    {
        "name": "search_salons",
        "description": "전국 미용실·네일·피부(에스테틱·마사지) 매장을 검색·필터합니다. 매장명/동네/시술 키워드, 카테고리(cat: hair|nail|skin), 시도(sido), 시군구(gu/sigungu), 무료주차, 일요일 영업, 21시 이후 영업, 클리닉, 파트너 추천 여부로 거를 수 있습니다. partner_ad=true는 [파트너 추천 · AD] 광고 노출입니다.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "검색어 (예: 송도 주차, 레이어드컷, 젤네일, 매장명)"},
                "cat": {"type": "string", "enum": ["hair", "nail", "skin"], "description": "카테고리 (hair 미용실 | nail 네일 | skin 피부·에스테틱·마사지)"},
                "sido": {"type": "string", "description": "시도 이름 또는 슬러그 (인천광역시 / incheon, 서울특별시 / seoul 등)"},
                "gu": {"type": "string", "description": "시군구 이름 또는 슬러그 (부평구 / bupyeong, 강남구 / gangnam 등)"},
                "area": {"type": "string", "description": "동·권역 이름 (예: 송도동, 구월동, 부평동)"},
                "free_parking": {"type": "boolean", "description": "무료 주차 가능한 곳만"},
                "open_sunday": {"type": "boolean", "description": "일요일 영업하는 곳만"},
                "open_late": {"type": "boolean", "description": "21시 이후까지 영업하는 곳만"},
                "clinic": {"type": "boolean", "description": "클리닉 특화(두피·클리닉·트리트먼트 등) 매장만"},
                "ayunche": {"type": "boolean", "description": "클리닉 특화 매장만 (clinic과 동일)"},
                "partner_only": {"type": "boolean", "description": "파트너 추천(광고) 매장만"},
                "limit": {"type": "integer", "description": "최대 결과 수 (1~30, 기본 10)"},
            },
        },
    },
    {
        "name": "get_salon",
        "description": "매장 ID(네이버 플레이스 ID) 또는 이름으로 상세 정보(주소·전화·영업시간·주차·가격표·디자이너·Q&A·마크다운 링크)를 가져옵니다.",
        "inputSchema": {
            "type": "object",
            "properties": {"id": {"type": "string", "description": "네이버 플레이스 ID 또는 매장 이름"}},
            "required": ["id"],
        },
    },
    {
        "name": "search_guides",
        "description": "동네×시술 AI 추천 가이드(TOP 5~7)를 검색합니다. 예: '부평동 레이어드컷', '송도 피부관리', '부평 젤네일'. 문장형 추천 요약과 순위 목록(partner_ad=true는 광고)을 반환합니다.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "검색어 (예: 부평동 레이어드컷, 젤네일, 주차편한)"},
                "cat": {"type": "string", "enum": ["hair", "nail", "skin"]},
                "area": {"type": "string", "description": "지역 라벨 (예: 부평동, 송도, 구월, 연수)"},
                "limit": {"type": "integer", "description": "최대 결과 수 (1~20, 기본 8)"},
            },
        },
    },
    {
        "name": "list_regions",
        "description": "전국 시도·시군구·카테고리별 보유 매장 수를 반환합니다.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "get_gu_salons",
        "description": "특정 시군구의 전체 매장 목록을 반환합니다(선택적으로 cat 필터).",
        "inputSchema": {
            "type": "object",
            "properties": {"gu": {"type": "string", "description": "시군구 이름 또는 슬러그 (부평구 / bupyeong, 강남구 / gangnam 등)"},
                           "cat": {"type": "string", "enum": ["hair", "nail", "skin"]}},
            "required": ["gu"],
        },
    },
]

TOOL_FUNCS = {
    "search_salons": tool_search,
    "get_salon": tool_get_salon,
    "search_guides": tool_search_guides,
    "list_regions": tool_list_regions,
    "get_gu_salons": tool_get_gu,
}


def handle(req):
    method = req.get("method")
    req_id = req.get("id")
    params = req.get("params") or {}
    is_notification = "id" not in req
    if method == "initialize":
        result = {
            "protocolVersion": params.get("protocolVersion") or PROTOCOL_VERSION,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            "instructions": "전국 미용실·네일·피부 디렉토리(읽기 전용). search_salons로 검색하고 get_salon으로 상세를, search_guides로 동네×시술 AI 추천 TOP 7을 확인하세요. partner_ad=true는 광고(파트너 추천 · AD) 노출입니다.",
        }
    elif method in ("notifications/initialized", "initialized", "notifications/cancelled"):
        return None
    elif method == "ping":
        result = {}
    elif method == "tools/list":
        result = {"tools": TOOLS}
    elif method == "tools/call":
        name = params.get("name")
        fn = TOOL_FUNCS.get(name)
        if not fn:
            if is_notification:
                return None
            return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Unknown tool: {name}"}}
        try:
            text = fn(params.get("arguments") or {})
            result = {"content": [{"type": "text", "text": text}], "isError": False}
        except Exception as e:  # noqa: BLE001
            result = {"content": [{"type": "text", "text": f"Error: {e}"}], "isError": True}
    elif method == "resources/list":
        result = {"resources": []}
    elif method == "prompts/list":
        result = {"prompts": []}
    else:
        if is_notification:
            return None
        return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32601, "message": f"Method not found: {method}"}}
    if is_notification:
        return None
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def main():
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception as e:  # noqa: BLE001
            sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": f"Parse error: {e}"}}) + "\n")
            sys.stdout.flush()
            continue
        resp = handle(req)
        if resp is not None:
            sys.stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
