/* 뷰티디렉 — 검색·필터·계단식 지역 선택·랭킹·라이트박스·디자이너 모달 (의존성 없음) */
(function () {
  "use strict";

  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }
  function hasClass(el, c) { return el && el.classList && el.classList.contains(c); }
  function parseAttrList(v) {
    return String(v || "").split(/\s+/).filter(Boolean);
  }

  /* ---------------- 카드 핵심 비교 정보 공용 헬퍼 ---------------- */
  var TAG_KO = {
    partner: "파트너 추천", booking: "네이버 예약", free: "무료주차", parking: "주차가능",
    sunday: "일요일 영업", late: "늦게까지(21시+)", ayunche: "클리닉 특화", clinic: "클리닉 특화",
    mens: "남성전문", gel: "젤네일", lashes: "속눈썹", skincare: "피부관리",
    acne: "문제성피부", waxing: "왁싱", massage: "마사지"
  };
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function truncStr(s, n) {
    s = String(s == null ? "" : s);
    return s.length > n ? s.slice(0, n - 1) + "…" : s;
  }
  function parkingShortOf(s) {
    var p = (s && s.parking) || {};
    if (p.free) return "무료주차";
    if (p.available) return String(p.label || "") === "유료" ? "유료주차" : "주차가능";
    if (String(p.label || "") === "불가") return "주차불가";
    return "";
  }
  function closedOk(c) {
    var t = String(c || "").trim();
    if (!t || t.indexOf("정보 없음") !== -1 || t === "없음" || t === "휴무 없음" || t === "무휴") return "";
    return t;
  }

  /* ---------------- 카드(경량 레코드) 공용 렌더링 ---------------- */
  function prepareCardRecord(r, i) {
    r._i = i;
    var tags = r.tags || [];
    var bits = [r.name, r.sido, r.gu, r.area, r.addr, r.catn, r.price || r.pr,
      tags.map(function (t) { return TAG_KO[t] || t; }).join(" "),
      (r.styles || []).map(function (x) { return x.n; }).join(" "),
      (r.kws || []).map(function (x) { return x.n; }).join(" "),
      (r.amen || []).join(" "), (r.des || []).join(" "), (r.menus || []).join(" ")];
    r._hay = norm(bits.join(" "));
    // 카테고리 페이지(/hair/ 등) 시술 매칭용 — 공백 제거·소문자
    function flat(v) { return String(v == null ? "" : v).toLowerCase().replace(/\s+/g, ""); }
    r._nameN = flat(r.name);
    r._stylesN = flat((r.styles || []).map(function (x) { return x.n; }).join(" "));
    r._menusN = flat((r.menus || []).join(" "));
    r._kwN = flat((r.kws || []).map(function (x) { return x.n; }).join(" "));
    r._desN = flat((r.des || []).join(" "));
    r._hayN = flat(bits.join(" "));
  }
  function recParkingLabel(r) {
    var p = r.pk || {};
    if (p.f) return "무료주차";
    if (p.a) return String(p.l || "") === "유료" ? "유료주차" : "주차가능";
    if (String(p.l || "") === "불가") return "주차불가";
    return "";
  }
  function recParkingDetail(r) {
    var p = r.pk || {};
    if (r.pt) return truncStr(r.pt, 60);
    if (p.s) return truncStr(p.s, 60);
    var be = [p.b, p.e].filter(Boolean).join(" ");
    return be ? truncStr(be, 60) : "";
  }
  function recFacts(r) {
    var out = [];
    var price = r.price || "";
    if (!price && r.styles && r.styles.length && r.styles[0].p && r.styles[0].p !== "가격표 참고") {
      price = (r.styles[0].n + " " + r.styles[0].p).trim();
    }
    if (!price && r.pr) price = r.pr;
    if (price) out.push(["가격", truncStr(price, 40)]);
    var pl = recParkingLabel(r), pd = recParkingDetail(r);
    if (pl) out.push(["주차", truncStr(pl + (pd ? " · " + pd : ""), 60)]);
    else if (pd) out.push(["주차", pd]);
    if (r.hrs) out.push(["영업", truncStr(r.hrs, 60)]);
    if (r.closed) out.push(["휴무", truncStr(r.closed, 32)]);
    return out;
  }
  function recBadgeHtml(r) {
    var out = [];
    var tags = r.tags || [];
    if (r.partner) out.push('<span class="tag-sponsored">SPONSORED</span>');
    (r.pb || []).forEach(function (b) { out.push('<span class="badge badge-custom">' + escHtml(b) + '</span>'); });
    if (tags.indexOf("clinic") !== -1 || tags.indexOf("ayunche") !== -1) out.push('<span class="badge badge-accent">클리닉 특화</span>');
    if (tags.indexOf("free") !== -1) out.push('<span class="badge badge-good">무료주차</span>');
    else if (tags.indexOf("parking") !== -1) out.push('<span class="badge">주차가능</span>');
    if (tags.indexOf("sunday") !== -1) out.push('<span class="badge">일요일 영업</span>');
    if (tags.indexOf("late") !== -1) out.push('<span class="badge">21시 이후</span>');
    if (tags.indexOf("booking") !== -1) out.push('<span class="badge">네이버 예약</span>');
    if (tags.indexOf("mens") !== -1) out.push('<span class="badge">남성전문</span>');
    return out.join("");
  }
  function recCardHtml(r) {
    var durl = withRoot("p/" + r.cat + "/" + encodeURIComponent(r.id) + "/index.html");
    var thumb = r.img
      ? '<a class="salon-thumb" href="' + durl + '" tabindex="-1" aria-hidden="true"><img class="salon-thumb-img" src="' + escHtml(r.img) + '" alt="' + escHtml(r.name) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a>'
      : '<a class="salon-thumb is-empty" href="' + durl + '" tabindex="-1" aria-hidden="true"><span class="salon-thumb-empty">' + escHtml((r.name || "?").slice(0, 1)) + '</span></a>';
    var meta = [r.catn, r.sido, r.gu, r.area].filter(Boolean).map(escHtml).join(" · ");
    var facts = recFacts(r).map(function (f) {
      return '<span class="salon-fact"><span class="fact-k">' + f[0] + '</span> ' + escHtml(f[1]) + '</span>';
    }).join("");
    var factsHtml = facts ? '<div class="salon-facts">' + facts + '</div>' : "";
    var styles = (r.styles || []).slice(0, 2).map(function (ps) {
      var im = ps.i ? '<img class="salon-style-img" src="' + escHtml(ps.i) + '" alt="' + escHtml(ps.n) + '" loading="lazy" decoding="async" referrerpolicy="no-referrer" width="72" height="72">' : "";
      return '<span class="salon-style">' + im + '<span class="salon-style-txt"><b>' + escHtml(ps.n) + '</b><em>' + escHtml(ps.p || "") + '</em></span></span>';
    }).join("");
    var stylesHtml = styles ? '<div class="salon-styles">' + styles + '</div>' : "";
    var des = r.des || [];
    var extraLine = "";
    if ((r.desN || 0) > 0 || des.length) {
      var dlabel = r.cat === "hair" ? "디자이너" : (r.cat === "nail" ? "네일" : "관리사");
      var dnames = des.slice(0, 3).join(", ");
      var more = (r.desN || 0) > 3 ? " 외 " + (r.desN - 3) + "명" : "";
      extraLine = '<p class="salon-line"><span class="line-k">' + dlabel + '</span> ' + (r.desN || des.length) + '명 · ' + escHtml(dnames + more) + '</p>';
    }
    var kws = r.kws || [];
    var kwHtml = kws.length ? '<p class="salon-kw">' + kws.slice(0, 2).map(function (k) {
      return '<span>“' + escHtml(k.n) + '” <b>' + Number(k.c || 0).toLocaleString("ko-KR") + '명</b></span>';
    }).join(" · ") + '</p>' : "";
    var amen = r.amen || [];
    var amenHtml = amen.length ? '<div class="salon-amen">' + amen.slice(0, 4).map(function (a) { return '<span class="badge">' + escHtml(a) + '</span>'; }).join("") + '</div>' : "";
    var side = [];
    if (r.partner) side.push('<span class="tag-sponsored">SPONSORED</span>');
    if (r.score) side.push('<span class="rating-chip">★ ' + Number(r.score).toFixed(2) + '</span>');
    if (r.rev) side.push('<span class="review-count">리뷰 ' + Number(r.rev).toLocaleString("ko-KR") + '</span>');
    else if (r.price) side.push('<span class="price-note">' + escHtml(r.price) + '</span>');
    var naver = r.naver || ("https://map.naver.com/p/search/" + encodeURIComponent(r.name + " " + (r.addr || "")));
    side.push('<a class="mini-cta" href="' + escHtml(naver) + '" target="_blank" rel="noopener nofollow">네이버에서 보기</a>');
    return '<article class="salon-item' + (r.partner ? ' is-partner' : '') + '">' +
      thumb +
      '<div class="salon-main">' +
      '<h3 class="salon-title"><a href="' + durl + '">' + escHtml(r.name) + '</a></h3>' +
      '<p class="salon-meta">' + meta + '</p>' + factsHtml +
      '<p class="salon-badges">' + recBadgeHtml(r) + '</p>' + stylesHtml + extraLine + kwHtml + amenHtml +
      '</div>' +
      '<div class="salon-side">' + side.join("") + '</div>' +
      '</article>';
  }

  /* ---------------- 토스트 ---------------- */
  var toastTimer = null;
  function uiToast(msg) {
    var el = document.querySelector(".ui-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "ui-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("is-show"); }, 2300);
  }

  function copyText(text) {
    var t = String(text == null ? "" : text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { return true; }).catch(function () { return legacyCopy(t); });
    }
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    try {
      var ta = document.createElement("textarea");
      ta.value = t; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.left = "-9999px"; ta.style.top = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* ---------------- 계단식 지역 선택 (공용) ---------------- */
  // tree: [{ n: 시도명/약칭, s: slug, g: [{ n, s, ... }] }]
  function cascadeSelects(scope) {
    return {
      sido: scope.querySelector("[data-sido-select]"),
      sg: scope.querySelector("[data-sigungu-select]"),
      dong: scope.querySelector("[data-dong-select]")
    };
  }
  function fillOptions(sel, placeholder, rows) {
    if (!sel) return;
    var html = '<option value="">' + placeholder + "</option>";
    (rows || []).forEach(function (r) {
      html += '<option value="' + String(r.v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;") + '">' +
        String(r.t).replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</option>";
    });
    sel.innerHTML = html;
    sel.disabled = !(rows && rows.length);
  }

  function regionTree() {
    if (!Array.isArray(window.__REGION_TREE)) return [];
    if (!window.__REGION_TREE_SORTED) {
      window.__REGION_TREE = sortRegionTree(window.__REGION_TREE);
      window.__REGION_TREE_SORTED = true;
    }
    return window.__REGION_TREE;
  }
  /* 한국어 가나다순 비교 — 시/도·시/군/구·동 이름 전체에 일관되게 적용한다.
     (옵션 라벨에 " (550곳)" 접미사가 붙어도 정렬은 이름(n) 기준) */
  function cmpKo(a, b) {
    return String(a == null ? "" : a).localeCompare(String(b == null ? "" : b), "ko");
  }
  function sortRegionTree(tree) {
    return (Array.isArray(tree) ? tree : []).map(function (s) {
      var sj = {};
      for (var sk in s) sj[sk] = s[sk];
      sj.g = (s.g || []).slice().sort(function (a, b) { return cmpKo(a.n, b.n); }).map(function (g) {
        if (!Array.isArray(g.d)) return g;
        var gj = {};
        for (var gk in g) gj[gk] = g[gk];
        gj.d = g.d.slice().sort(cmpKo);
        return gj;
      });
      return sj;
    }).sort(function (a, b) { return cmpKo(a.n, b.n); });
  }
  function sortSlotTree(tree) {
    return (Array.isArray(tree) ? tree : []).map(function (s) {
      var sj = {};
      for (var sk in s) sj[sk] = s[sk];
      sj.g = (s.g || []).slice().sort(function (a, b) { return cmpKo(a.n, b.n); });
      return sj;
    }).sort(function (a, b) { return cmpKo(a.n, b.n); });
  }
  // 페이지 루트 기준 상대경로(홈="", /guide/=".."). body[data-root] 에서 읽는다.
  function pageRoot() {
    var r = (document.body && document.body.getAttribute("data-root")) || "";
    return String(r).replace(/\/+$/, "");
  }
  function withRoot(path) {
    var r = pageRoot();
    return r ? r + "/" + path : path;
  }
  function findSido(tree, slug) {
    for (var i = 0; i < tree.length; i++) if (tree[i].s === slug) return tree[i];
    return null;
  }
  function findSg(sido, slug) {
    if (!sido) return null;
    for (var i = 0; i < sido.g.length; i++) if (sido.g[i].s === slug) return sido.g[i];
    return null;
  }

  /* ---------------- 필터 루트 (홈 + 시군구×카테고리 목록) ---------------- */
  function initRoot(root) {
    var listWrap = root.parentElement;
    var salonWrap = listWrap.querySelector("[data-salon-list]") || listWrap;
    var search = root.querySelector("[data-search]");
    var guSelect = root.querySelector("[data-gu-select]");
    var regionSelect = root.querySelector("[data-region-select]");
    var sortSelect = root.querySelector("[data-sort]");
    var chips = Array.prototype.slice.call(root.querySelectorAll("[data-chip]"));
    var catChips = Array.prototype.slice.call(root.querySelectorAll("[data-cat-chip]"));
    var areaChips = Array.prototype.slice.call(root.querySelectorAll("[data-area-chip]"));
    var svcChips = Array.prototype.slice.call(root.querySelectorAll("[data-svc-chip]"));
    var countEl = root.querySelector("[data-count]");
    var moreBtn = listWrap ? listWrap.querySelector("[data-more]") : null;
    var initialLimit = parseInt((salonWrap && salonWrap.getAttribute("data-initial-limit")) || (listWrap && listWrap.getAttribute("data-initial-limit")) || "0", 10);
    var showAll = false;
    var activeArea = "";
    var activeCat = "";
    var activeSvc = "";
    var activeChips = {};
    // cascade
    var cs = cascadeSelects(root);
    var tree = regionTree();
    var activeSido = "", activeSigungu = "", activeDong = "";
    var pendingRank = null;

    var items = Array.prototype.slice.call(salonWrap.querySelectorAll(".salon-item"));
    if (!items.length) return;

    items.forEach(function (el, i) {
      el.setAttribute("data-order", String(i));
    });

    function buildSgOptions(sidoSlug, keepValue) {
      if (!cs.sg) return;
      var sd = findSido(tree, sidoSlug);
      var rows = sd ? sd.g.map(function (g) { return { v: g.s, t: g.n + " (" + (g.c[0] + g.c[1] + g.c[2]) + "곳)" }; }) : [];
      fillOptions(cs.sg, sd ? sd.n + " 시/군/구" : "시/군/구", rows);
      if (keepValue && rows.some(function (r) { return r.v === keepValue; })) cs.sg.value = keepValue;
      buildDongOptions(sidoSlug, keepValue ? cs.sg.value : "", keepValue === cs.sg.value);
    }
    function buildDongOptions(sidoSlug, sgSlug, keepValue) {
      if (!cs.dong) return;
      var sd = findSido(tree, sidoSlug);
      var sg = findSg(sd, sgSlug);
      var rows = sg ? (sg.d || []).map(function (d) { return { v: d, t: d }; }) : [];
      var keep = keepValue ? cs.dong.value : "";
      fillOptions(cs.dong, sg ? sg.n + " 읍/면/동" : "동", rows);
      if (keep && rows.some(function (r) { return r.v === keep; })) cs.dong.value = keep;
    }
    if (cs.sido) {
      fillOptions(cs.sido, "시/도 선택", tree.map(function (s) { return { v: s.s, t: s.n }; }));
      cs.sido.addEventListener("change", function () {
        activeSido = cs.sido.value;
        activeSigungu = ""; activeDong = "";
        buildSgOptions(activeSido, "");
        apply();
      });
      if (cs.sg) cs.sg.addEventListener("change", function () {
        activeSigungu = cs.sg.value;
        activeDong = "";
        buildDongOptions(activeSido, activeSigungu, false);
        apply();
      });
      if (cs.dong) cs.dong.addEventListener("change", function () {
        activeDong = cs.dong.value;
        apply();
        if (pendingRank && activeDong) {
          var p = pendingRank;
          pendingRank = null;
          setCat(p.cat);
          if (search) search.value = p.kw;
          hideRankHint();
          scrollToDirectory();
        }
      });
    }

    function setCat(cat) {
      activeCat = cat || "";
      if (catChips.length) {
        catChips.forEach(function (c) {
          var on = (c.getAttribute("data-cat-chip") || "") === activeCat;
          c.classList.toggle("is-active", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
      }
      apply();
    }

    function itemMatches(el, qTokens) {
      var tags = (el.getAttribute("data-tags") || "").split(" ");
      if (guSelect && guSelect.value) {
        if ((el.getAttribute("data-gu") || "") !== guSelect.value) return false;
      }
      if (regionSelect && regionSelect.value) {
        if ((el.getAttribute("data-region") || "") !== regionSelect.value) return false;
      }
      if (activeSido && (el.getAttribute("data-sido") || "") !== activeSido) return false;
      if (activeSigungu && (el.getAttribute("data-sigungu") || "") !== activeSigungu) return false;
      if (activeDong && (el.getAttribute("data-area") || "") !== activeDong) return false;
      if (activeCat && (el.getAttribute("data-cat") || "") !== activeCat) return false;
      if (activeSvc) {
        if (parseAttrList(el.getAttribute("data-svc")).indexOf(activeSvc) === -1) return false;
      }
      if (activeArea) {
        var meta = el.querySelector(".salon-meta");
        if (!meta || norm(meta.textContent).indexOf(norm(activeArea)) === -1) return false;
      }
      for (var i = 0; i < chips.length; i++) {
        var key = chips[i].getAttribute("data-chip");
        if (!activeChips[key]) continue;
        if (key === "clinic") {
          if (tags.indexOf("clinic") === -1 && tags.indexOf("ayunche") === -1) return false;
        } else if (tags.indexOf(key) === -1) {
          return false;
        }
      }
      if (qTokens.length) {
        var hay = norm(el.getAttribute("data-q") || el.textContent);
        for (var j = 0; j < qTokens.length; j++) {
          if (hay.indexOf(qTokens[j]) === -1) return false;
        }
      }
      return true;
    }

    function isFiltering(qTokens) {
      return qTokens.length > 0 || !!activeArea || !!activeCat || !!activeSvc ||
        !!activeSido || !!activeSigungu || !!activeDong ||
        !!Object.keys(activeChips).filter(function (k) { return activeChips[k]; }).length ||
        (guSelect && !!guSelect.value) || (regionSelect && !!regionSelect.value);
    }

    function apply() {
      var q = search ? norm(search.value) : "";
      var qTokens = q ? q.split(" ").filter(Boolean) : [];
      var filtering = isFiltering(qTokens);
      var shown = 0;
      var matched = 0;

      items.forEach(function (el) {
        var ok = itemMatches(el, qTokens);
        if (!ok) {
          el.classList.add("is-hidden");
          return;
        }
        matched++;
        if (filtering || showAll || initialLimit <= 0) {
          el.classList.remove("is-hidden");
          el.classList.remove("more-hidden");
          shown++;
        } else if (matched <= initialLimit) {
          el.classList.remove("is-hidden");
          el.classList.remove("more-hidden");
          shown++;
        } else {
          el.classList.remove("is-hidden");
          el.classList.add("more-hidden");
        }
      });

      if (listWrap) {
        var groups = listWrap.querySelectorAll("[data-area-group]");
        Array.prototype.forEach.call(groups, function (g) {
          var visible = g.querySelectorAll(".salon-item:not(.is-hidden)").length;
          if (activeArea || activeCat || activeSvc || qTokens.length || Object.keys(activeChips).filter(function (k) { return activeChips[k]; }).length) {
            g.classList.toggle("is-hidden", visible === 0);
          } else {
            g.classList.remove("is-hidden");
          }
        });
      }

      if (countEl) {
        var total = items.length;
        if (filtering) {
          countEl.textContent = matched + "곳 찾음";
        } else {
          countEl.textContent = "전체 " + total + "곳";
        }
      }
      if (moreBtn) {
        var hiddenMore = salonWrap ? salonWrap.querySelectorAll(".salon-item.more-hidden").length : 0;
        if (filtering || showAll || hiddenMore === 0) {
          moreBtn.parentElement.classList.add("is-hidden");
        } else {
          moreBtn.parentElement.classList.remove("is-hidden");
          moreBtn.textContent = "더 보기 (" + hiddenMore + "곳)";
        }
      }
    }

    function sortItems() {
      if (!sortSelect || !listWrap) return;
      var mode = sortSelect.value;
      var listWrapEl = listWrap;
      var containers = listWrapEl.querySelectorAll("[data-area-list]").length
        ? Array.prototype.slice.call(listWrapEl.querySelectorAll("[data-area-list]"))
        : (salonWrap !== listWrapEl ? [salonWrap] : [listWrapEl]);
      containers.forEach(function (container) {
        var its = Array.prototype.slice.call(container.querySelectorAll(".salon-item"));
        its.sort(function (a, b) {
          var pa = a.classList.contains("is-partner") ? 0 : 1;
          var pb = b.classList.contains("is-partner") ? 0 : 1;
          if (pa !== pb) return pa - pb;
          if (mode === "reviews") {
            return (parseInt(b.getAttribute("data-reviews") || "0", 10) - parseInt(a.getAttribute("data-reviews") || "0", 10)) ||
              (parseInt(a.getAttribute("data-order") || "0", 10) - parseInt(b.getAttribute("data-order") || "0", 10));
          }
          if (mode === "svc") {
            return (parseInt(b.getAttribute("data-svc-n") || "0", 10) - parseInt(a.getAttribute("data-svc-n") || "0", 10)) ||
              (parseInt(b.getAttribute("data-reviews") || "0", 10) - parseInt(a.getAttribute("data-reviews") || "0", 10)) ||
              (parseInt(a.getAttribute("data-order") || "0", 10) - parseInt(b.getAttribute("data-order") || "0", 10));
          }
          if (mode === "name") {
            return (a.getAttribute("data-name") || "").localeCompare(b.getAttribute("data-name") || "", "ko");
          }
          return parseInt(a.getAttribute("data-order") || "0", 10) - parseInt(b.getAttribute("data-order") || "0", 10);
        });
        its.forEach(function (el) { container.appendChild(el); });
      });
    }

    if (search) search.addEventListener("input", apply);
    if (guSelect) guSelect.addEventListener("change", apply);
    if (regionSelect) regionSelect.addEventListener("change", apply);
    catChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        setCat(chip.getAttribute("data-cat-chip") || "");
      });
    });
    if (sortSelect) sortSelect.addEventListener("change", function () { sortItems(); apply(); });
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var key = chip.getAttribute("data-chip");
        activeChips[key] = !activeChips[key];
        chip.classList.toggle("is-active", !!activeChips[key]);
        chip.setAttribute("aria-pressed", activeChips[key] ? "true" : "false");
        apply();
      });
    });
    areaChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var area = chip.getAttribute("data-area-chip") || "";
        activeArea = activeArea === area ? "" : area;
        areaChips.forEach(function (c) {
          c.classList.toggle("is-active", (c.getAttribute("data-area-chip") || "") === activeArea);
        });
        apply();
      });
    });
    svcChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var key = chip.getAttribute("data-svc-chip") || "";
        activeSvc = activeSvc === key ? "" : key;
        svcChips.forEach(function (c) {
          var on = (c.getAttribute("data-svc-chip") || "") === activeSvc;
          c.classList.toggle("is-active", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
        sortItems();
        apply();
      });
    });
    if (moreBtn) {
      moreBtn.addEventListener("click", function () { showAll = true; apply(); });
    }

    /* URL 파라미터: ?q= &cat= &sido=&sigungu=&dong= */
    try {
      var params = new URLSearchParams(window.location.search);
      var q0 = params.get("q");
      if (q0 && search) search.value = q0;
      var cat0 = params.get("cat");
      if (cat0 && catChips.length) {
        var known = catChips.some(function (c) { return (c.getAttribute("data-cat-chip") || "") === cat0; });
        if (known) setCat(cat0);
      }
      var sd0 = params.get("sido");
      var sg0 = params.get("sigungu");
      var dg0 = params.get("dong");
      if (cs.sido && sd0) {
        var sdObj = findSido(tree, sd0);
        if (sdObj) {
          cs.sido.value = sd0;
          activeSido = sd0;
          cs.sido.dispatchEvent(new Event("change"));
          if (sg0 && cs.sg) {
            cs.sg.value = sg0;
            activeSigungu = sg0;
            cs.sg.dispatchEvent(new Event("change"));
            if (dg0 && cs.dong) {
              if (findSg(sdObj, sg0) && (findSg(sdObj, sg0).d || []).indexOf(dg0) !== -1) {
                cs.dong.value = dg0;
                activeDong = dg0;
              }
            }
          }
        }
      } else if (dg0 && areaChips.length) {
        // 동네×카테고리 페이지에서 ?dong= 필터
        activeArea = dg0;
        areaChips.forEach(function (c) {
          c.classList.toggle("is-active", (c.getAttribute("data-area-chip") || "") === activeArea);
        });
      }
    } catch (e) { /* noop */ }

    /* 랭킹 클릭 → 선택 동네가 있으면 즉시 필터, 없으면 계단식 선택으로 안내 */
    function scrollToDirectory() {
      var dir = document.getElementById("directory") || salonWrap;
      if (dir && dir.scrollIntoView) dir.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    function rankHintEl() {
      return document.querySelector("[data-rank-hint]");
    }
    function hideRankHint() {
      var h = rankHintEl();
      if (h) { h.hidden = true; h.textContent = ""; }
    }
    function showRankGuide(label) {
      var h = rankHintEl();
      if (h) {
        h.hidden = false;
        h.textContent = "‘" + label + "’ 결과를 보려면 아래 지역 선택에서 시/도 → 시/군/구 → 동을 고른 뒤 다시 눌러 주세요. 동네를 고르면 바로 이 동네 결과로 이동합니다.";
      }
      if (root.scrollIntoView) root.scrollIntoView({ behavior: "smooth", block: "center" });
      var cwrap = root.querySelector("[data-cascade]");
      if (cwrap) {
        cwrap.classList.remove("is-pulse");
        void cwrap.offsetWidth;
        cwrap.classList.add("is-pulse");
      }
      var targetSel = cs.sido && !cs.sido.value ? cs.sido : (cs.sg && cs.sido.value && !cs.sg.value ? cs.sg : cs.dong);
      if (targetSel && targetSel.focus) targetSel.focus();
    }
    // 랭킹(.rank-item) 클릭 처리는 홈 지연 목록과 공용인 initRankItems()에서 바인딩한다.

    sortItems();
    apply();
  }

  /* ---------------- 홈: 전체 매장 목록 지연 로드 (경량 카드 데이터) ---------------- */
  // 홈 index.html에는 대표 매장 소수만 정적으로 렌더하고,
  // 검색·지역·조건 선택 시 data/cards/{sido}.json(또는 all.json)을 불러와 카드를 그린다.
  function initHomeDirectory(root) {
    var section = root.parentElement;
    var listEl = section ? section.querySelector("[data-salon-list]") : null;
    if (!listEl) return;
    var moreBtn = section.querySelector("[data-more]");
    var moreRow = moreBtn ? moreBtn.parentElement : null;
    var loadBtn = section.querySelector("[data-home-load]");
    var loadRow = loadBtn ? loadBtn.parentElement : null;
    var statusEl = root.querySelector("[data-home-status]");
    var search = root.querySelector("[data-search]");
    var sortSelect = root.querySelector("[data-sort]");
    var countEl = root.querySelector("[data-count]");
    var chips = Array.prototype.slice.call(root.querySelectorAll("[data-chip]"));
    var catChips = Array.prototype.slice.call(root.querySelectorAll("[data-cat-chip]"));
    var cs = cascadeSelects(root);
    var tree = regionTree();
    var totalAll = parseInt((section && section.getAttribute("data-total")) || root.getAttribute("data-home-total") || "0", 10);
    var PAGE = parseInt(listEl.getAttribute("data-initial-limit") || "30", 10) || 30;

    var activeSido = "", activeSigungu = "", activeDong = "", activeCat = "";
    var activeChips = {};
    var condKeys = chips.map(function (c) { return c.getAttribute("data-chip") || ""; }).filter(Boolean);
    var limit = PAGE;
    var cache = {};
    var curKey = "";
    var curList = null;
    var reqSeq = 0;
    var searchTimer = null;

    function setStatus(msg) {
      if (!statusEl) return;
      statusEl.hidden = !msg;
      statusEl.textContent = msg || "";
    }
    function hasAnyChip() {
      for (var i = 0; i < condKeys.length; i++) if (activeChips[condKeys[i]]) return true;
      return false;
    }

    /* ----- 계단식 지역 선택 ----- */
    function buildSgOptions(sidoSlug, keepValue) {
      if (!cs.sg) return;
      var sd = findSido(tree, sidoSlug);
      var rows = sd ? sd.g.map(function (g) { return { v: g.s, t: g.n + " (" + (g.c[0] + g.c[1] + g.c[2]) + "곳)" }; }) : [];
      fillOptions(cs.sg, sd ? sd.n + " 시/군/구" : "시/군/구", rows);
      if (keepValue && rows.some(function (r) { return r.v === keepValue; })) cs.sg.value = keepValue;
      buildDongOptions(sidoSlug, keepValue ? cs.sg.value : "", keepValue === cs.sg.value);
    }
    function buildDongOptions(sidoSlug, sgSlug, keepValue) {
      if (!cs.dong) return;
      var sd = findSido(tree, sidoSlug);
      var sg = findSg(sd, sgSlug);
      var rows = sg ? (sg.d || []).map(function (d) { return { v: d, t: d }; }) : [];
      var keep = keepValue ? cs.dong.value : "";
      fillOptions(cs.dong, sg ? sg.n + " 읍/면/동" : "동", rows);
      if (keep && rows.some(function (r) { return r.v === keep; })) cs.dong.value = keep;
    }
    if (cs.sido) {
      fillOptions(cs.sido, "시/도 선택", tree.map(function (s) { return { v: s.s, t: s.n }; }));
      cs.sido.addEventListener("change", function () {
        activeSido = cs.sido.value;
        activeSigungu = ""; activeDong = "";
        buildSgOptions(activeSido, "");
        ensureLoaded(true);
      });
      if (cs.sg) cs.sg.addEventListener("change", function () {
        activeSigungu = cs.sg.value;
        activeDong = "";
        buildDongOptions(activeSido, activeSigungu, false);
        ensureLoaded(true);
      });
      if (cs.dong) cs.dong.addEventListener("change", function () {
        activeDong = cs.dong.value;
        ensureLoaded(true);
      });
    }

    function setCat(cat) {
      activeCat = cat || "";
      catChips.forEach(function (c) {
        var on = (c.getAttribute("data-cat-chip") || "") === activeCat;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    /* ----- 카드 데이터 로드 ----- */
    function loadKey(key) {
      var hit = cache[key];
      if (hit && hit.promise) return hit.promise;
      var rec = { promise: null, list: null };
      rec.promise = fetch(withRoot("data/cards/" + key + ".json"), { cache: "no-cache" })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.json();
        })
        .then(function (data) {
          var arr = (data && data.salons) || [];
          for (var i = 0; i < arr.length; i++) prepareCardRecord(arr[i], i);
          rec.list = arr;
          return arr;
        });
      rec.promise.catch(function () { delete cache[key]; });
      cache[key] = rec;
      return rec.promise;
    }
    function ensureLoaded(resetLimit) {
      var key = activeSido || "all";
      if (resetLimit) limit = PAGE;
      if (curKey === key && curList) { render(); return; }
      var seq = ++reqSeq;
      curKey = key;
      curList = null;
      setStatus(key === "all" ? "전체 매장 목록을 불러오는 중…" : "지역 매장 목록을 불러오는 중…");
      listEl.classList.add("is-loading");
      loadKey(key).then(function (arr) {
        if (seq !== reqSeq) return;
        curList = arr;
        listEl.classList.remove("is-loading");
        setStatus("");
        render();
      }).catch(function () {
        if (seq !== reqSeq) return;
        curList = null; curKey = "";
        listEl.classList.remove("is-loading");
        setStatus("매장 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      });
    }

    /* ----- 필터·정렬 ----- */
    function matches(r, qt) {
      if (activeSido && r.ss !== activeSido) return false;
      if (activeSigungu && r.sgs !== activeSigungu) return false;
      if (activeDong && r.area !== activeDong) return false;
      if (activeCat && r.cat !== activeCat) return false;
      var tags = r.tags || [];
      for (var i = 0; i < condKeys.length; i++) {
        var key = condKeys[i];
        if (!activeChips[key]) continue;
        if (key === "clinic") {
          if (tags.indexOf("clinic") === -1 && tags.indexOf("ayunche") === -1) return false;
        } else if (tags.indexOf(key) === -1) return false;
      }
      if (qt.length) {
        for (var j = 0; j < qt.length; j++) if (r._hay.indexOf(qt[j]) === -1) return false;
      }
      return true;
    }
    function sortList(list) {
      var mode = sortSelect ? sortSelect.value : "default";
      if (mode === "reviews") {
        list.sort(function (a, b) { return ((b.rev || 0) - (a.rev || 0)) || (a._i - b._i); });
      } else if (mode === "name") {
        list.sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || ""), "ko") || (a._i - b._i); });
      } else {
        list.sort(function (a, b) { return a._i - b._i; });
      }
      var partners = [], rest = [];
      for (var i = 0; i < list.length; i++) (list[i].partner ? partners : rest).push(list[i]);
      return partners.concat(rest);
    }

    function render() {
      if (!curList) return;
      var q = search ? norm(search.value) : "";
      var qt = q ? q.split(" ").filter(Boolean) : [];
      var filtering = !!(qt.length || activeCat || activeSido || activeSigungu || activeDong || hasAnyChip());
      var matched = [];
      for (var i = 0; i < curList.length; i++) if (matches(curList[i], qt)) matched.push(curList[i]);
      matched = sortList(matched);
      var shown = matched.slice(0, limit);
      if (shown.length) {
        listEl.innerHTML = shown.map(recCardHtml).join("");
      } else {
        listEl.innerHTML = '<p class="salon-empty">조건에 맞는 매장이 없습니다. 검색어나 지역·조건을 바꿔 보세요.</p>';
      }
      if (countEl) {
        countEl.textContent = filtering ? (matched.length.toLocaleString("ko-KR") + "곳 찾음") : ("전체 " + (totalAll || curList.length).toLocaleString("ko-KR") + "곳");
      }
      if (moreRow && moreBtn) {
        var remain = matched.length - shown.length;
        if (remain > 0) {
          moreRow.classList.remove("is-hidden");
          moreBtn.textContent = "더 보기 (" + remain.toLocaleString("ko-KR") + "곳)";
        } else {
          moreRow.classList.add("is-hidden");
        }
      }
      if (loadRow) loadRow.classList.add("is-hidden");
    }

    /* ----- 이벤트 ----- */
    if (search) {
      search.addEventListener("input", function () {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () { limit = PAGE; ensureLoaded(false); }, 160);
      });
      search.addEventListener("search", function () {
        clearTimeout(searchTimer);
        limit = PAGE; ensureLoaded(false);
      });
    }
    if (sortSelect) sortSelect.addEventListener("change", function () { ensureLoaded(false); });
    catChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        setCat(chip.getAttribute("data-cat-chip") || "");
        ensureLoaded(true);
      });
    });
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var key = chip.getAttribute("data-chip");
        activeChips[key] = !activeChips[key];
        chip.classList.toggle("is-active", !!activeChips[key]);
        chip.setAttribute("aria-pressed", activeChips[key] ? "true" : "false");
        ensureLoaded(true);
      });
    });
    if (moreBtn) moreBtn.addEventListener("click", function () { limit += PAGE; render(); });
    if (loadBtn) loadBtn.addEventListener("click", function () { ensureLoaded(true); });

    /* URL 파라미터: ?q= &cat= &sido=&sigungu=&dong= (있으면 자동으로 목록 로드) */
    var bootLoad = false;
    try {
      var params = new URLSearchParams(window.location.search);
      var q0 = params.get("q");
      if (q0 && search) { search.value = q0; bootLoad = true; }
      var cat0 = params.get("cat");
      if (cat0 && catChips.length) {
        var known = catChips.some(function (c) { return (c.getAttribute("data-cat-chip") || "") === cat0; });
        if (known) { setCat(cat0); bootLoad = true; }
      }
      var sd0 = params.get("sido");
      var sg0 = params.get("sigungu");
      var dg0 = params.get("dong");
      if (cs.sido && sd0) {
        var sdObj = findSido(tree, sd0);
        if (sdObj) {
          cs.sido.value = sd0;
          activeSido = sd0;
          buildSgOptions(sd0, sg0 && cs.sg ? sg0 : "");
          if (sg0 && cs.sg) {
            var sgObj = findSg(sdObj, sg0);
            if (sgObj) {
              cs.sg.value = sg0;
              activeSigungu = sg0;
              buildDongOptions(sd0, sg0, dg0 || "");
              if (dg0 && cs.dong && (sgObj.d || []).indexOf(dg0) !== -1) {
                cs.dong.value = dg0;
                activeDong = dg0;
              }
            }
          }
          bootLoad = true;
        }
      }
    } catch (e) { /* noop */ }
    if (bootLoad) ensureLoaded(true);
  }

  /* ---------------- 인기 시술 랭킹 클릭 → TOP 10 검색기로 전달 ---------------- */
  function initRankItems() {
    Array.prototype.forEach.call(document.querySelectorAll(".rank-item"), function (a) {
      a.addEventListener("click", function (ev) {
        if (!(window.__RANK10 && window.__RANK10.fromRankItem)) return;
        var cat = a.getAttribute("data-rank-cat") || "";
        var kw = a.getAttribute("data-rank-kw") || "";
        var label = a.getAttribute("data-rank-label") || kw;
        ev.preventDefault();
        window.__RANK10.fromRankItem(cat, kw, label);
      });
    });
  }

  /* ---------------- 우리 동네 시술 TOP 10 찾기 (홈 전용) ---------------- */
  var R10_HISTORY_KEY = "bd_rank10_recent_v1";
  var R10_HISTORY_MAX = 8;
  // 자주 쓰는 시술 이름 → 매장 정보에서 찾을 동의어·어간
  var R10_SYNONYMS = {
    "히피펌": ["히피펌", "히피"],
    "레이어드컷": ["레이어드컷", "레이어드"],
    "복구펌": ["복구펌", "복구"],
    "다운펌": ["다운펌"],
    "가일컷": ["가일"],
    "클리닉": ["클리닉", "두피", "트리트먼트"],
    "두피케어": ["두피"],
    "열펌": ["열펌", "매직", "셋팅", "디지털"],
    "매직": ["매직", "볼륨매직"],
    "염색": ["염색", "컬러"],
    "톤다운": ["톤다운", "탈색"],
    "볼륨컷": ["볼륨컷", "볼륨"],
    "젤네일": ["젤네일", "젤"],
    "자석젤": ["자석", "마그넷"],
    "문제성발톱": ["문제성발톱", "내성발톱", "문제성", "발톱", "무좀"],
    "이달의아트": ["이달의아트", "이달의", "아트"],
    "속눈썹펌": ["속눈썹펌", "속눈썹", "래쉬"],
    "윤곽관리": ["윤곽", "리프팅"],
    "트러블": ["트러블", "여드름", "모공"],
    "진정케어": ["진정"],
    "프라이빗": ["프라이빗", "1인", "단독"]
  };

  function initRank10() {
    var root = document.querySelector("[data-r10-root]");
    if (!root) return;
    var tree = regionTree();
    var sidoSel = root.querySelector("[data-r10-sido]");
    var sgSel = root.querySelector("[data-r10-sigungu]");
    var dongSel = root.querySelector("[data-r10-dong]");
    var kwInput = root.querySelector("[data-r10-keyword]");
    var goBtn = root.querySelector("[data-r10-go]");
    var cascade = root.querySelector("[data-r10-cascade]") || root;
    var hintEl = root.querySelector("[data-r10-hint]");
    var resultEl = root.querySelector("[data-r10-result]");
    var recentWrap = root.querySelector("[data-r10-recent]");
    var recentChips = root.querySelector("[data-r10-recent-chips]");
    var recentClear = root.querySelector("[data-r10-recent-clear]");
    var catChips = Array.prototype.slice.call(root.querySelectorAll("[data-r10-cat]"));
    var quickChips = Array.prototype.slice.call(root.querySelectorAll("[data-r10-quick]"));
    var themeBtns = Array.prototype.slice.call(document.querySelectorAll("[data-r10-theme]"));
    if (!sidoSel || !resultEl) return;

    var CAT_LABEL = { hair: "미용실", nail: "네일", skin: "피부·에스테틱" };
    var IDLE_HTML = resultEl.innerHTML;
    var activeCat = "";
    var sidoCache = {};
    var reqSeq = 0;

    function esc(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }
    function nrm(s) { return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, ""); }
    function nsp(s) { return String(s == null ? "" : s).toLowerCase().replace(/\s+/g, " ").trim(); }

    function findSido(slug) {
      for (var i = 0; i < tree.length; i++) if (tree[i].s === slug) return tree[i];
      return null;
    }
    function findSg(sd, slug) {
      if (!sd) return null;
      for (var i = 0; i < sd.g.length; i++) if (sd.g[i].s === slug) return sd.g[i];
      return null;
    }
    function regionText(sd, sg, dong) {
      return [sd ? sd.n : "", sg ? sg.n : "", dong || ""].filter(Boolean).join(" ");
    }

    function setHint(msg) {
      if (!hintEl) return;
      hintEl.hidden = !msg;
      hintEl.textContent = msg || "";
    }
    function pulseCascade() {
      if (!cascade) return;
      cascade.classList.remove("is-pulse");
      void cascade.offsetWidth;
      cascade.classList.add("is-pulse");
    }
    function scrollToWidget() {
      var sec = document.getElementById("rank10");
      if (sec && sec.scrollIntoView) sec.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    /* ----- 최근 검색 이력 (localStorage, 최대 8개) ----- */
    function loadHistory() {
      try {
        var a = JSON.parse(localStorage.getItem(R10_HISTORY_KEY) || "[]");
        return Array.isArray(a) ? a.slice(0, R10_HISTORY_MAX) : [];
      } catch (e) { return []; }
    }
    function saveHistory(arr) {
      try { localStorage.setItem(R10_HISTORY_KEY, JSON.stringify((arr || []).slice(0, R10_HISTORY_MAX))); } catch (e) { /* noop */ }
    }
    function historyLabel(it) {
      var area = [it.sidoName || "", it.sgName || "", it.dong || ""].filter(Boolean).join(" ");
      return area + " · " + (it.kw || (it.cat ? CAT_LABEL[it.cat] : "전체"));
    }
    function renderHistory() {
      if (!recentWrap || !recentChips) return;
      var arr = loadHistory();
      if (!arr.length) { recentWrap.hidden = true; recentChips.innerHTML = ""; return; }
      recentWrap.hidden = false;
      recentChips.innerHTML = arr.map(function (it, i) {
        return '<button type="button" class="chip r10-recent-chip" data-r10-recent-idx="' + i + '">' + esc(historyLabel(it)) + '</button>';
      }).join("");
    }
    function pushHistory(rec) {
      var arr = loadHistory().filter(function (x) {
        return !(x.sido === rec.sido && x.sg === rec.sg && x.dong === rec.dong && x.cat === rec.cat && x.kw === rec.kw);
      });
      arr.unshift(rec);
      saveHistory(arr.slice(0, R10_HISTORY_MAX));
      renderHistory();
    }

    /* ----- 지역 선택 ----- */
    function buildSigungu(sidoSlug, keepSg) {
      var sd = findSido(sidoSlug);
      fillOptions(sgSel, sd ? sd.n + " 시/군/구" : "시/군/구", sd ? sd.g.map(function (g) { return { v: g.s, t: g.n }; }) : []);
      if (keepSg && sgSel && sd && sd.g.some(function (g) { return g.s === keepSg; })) sgSel.value = keepSg;
    }
    function buildDong(sidoSlug, sgSlug, keepDong) {
      if (!dongSel) return;
      var sd = findSido(sidoSlug);
      var sg = findSg(sd, sgSlug);
      var rows = sg ? (sg.d || []).map(function (d) { return { v: d, t: d }; }) : [];
      fillOptions(dongSel, sg ? sg.n + " 읍/면/동" : "읍/면/동", rows);
      if (keepDong && rows.some(function (r) { return r.v === keepDong; })) dongSel.value = keepDong;
    }

    fillOptions(sidoSel, "시/도 선택", tree.map(function (s) { return { v: s.s, t: s.n }; }));

    /* ----- 시도별 매장 데이터 불러오기 + 검색용 색인 ----- */
    function parkingBlob(s) {
      var p = s.parking || {};
      return [p.summary, p.base, p.extra, p.note, p.available ? "주차가능" : "", p.free ? "무료주차" : ""].join(" ");
    }
    function buildSalonIndex(data) {
      var arr = (data && data.salons) || [];
      var out = { list: [], byId: {} };
      for (var i = 0; i < arr.length; i++) {
        var s = arr[i] || {};
        var menusN = nrm((s.menus || []).map(function (m) { return m.name; }).join(" "));
        var stylesN = nrm((s.popular_styles || []).map(function (m) { return (m.name || "") + " " + (m.desc || ""); }).join(" "));
        var kwN = nrm((s.visitor_keywords || []).map(function (k) { return k.name || k; }).join(" "));
        var designN = nrm((s.designer_profiles || []).map(function (d) { return [d.name, d.desc, (d.styles || []).join(" ")].join(" "); }).join(" "));
        var introN = nrm(s.intro || "");
        var hay = nrm([s.name, s.category_raw || s.category, s.intro, s.price_summary, s.price_range].join(" ") + " " +
          menusN + " " + stylesN + " " + kwN + " " + designN + " " +
          (s.amenities || []).join(" ") + " " + (s.facilities || []).join(" ") + " " + (s.tags || []).join(" ") + " " + parkingBlob(s));
        var rec = {
          s: s, id: String(s.id || ""), cat: s.cat || "hair", name: s.name || "",
          dong: s.dong || s.area || "", sigungu: s.sigungu || s.gu || "",
          review: Number(s.review_count) || 0, rating: Number(s.review_score) || 0,
          partner: !!s.partner, zp: (s.partner && s.partner.priority) || 99,
          hay: hay, nameN: nrm(s.name), menusN: menusN, stylesN: stylesN, kwN: kwN, designN: designN, introN: introN
        };
        out.list.push(rec);
        out.byId[rec.id] = rec;
      }
      return out;
    }
    function loadSido(slug) {
      var c = sidoCache[slug];
      if (c && c.promise) return c.promise;
      var url = withRoot("data/salons/" + slug + ".json");
      var p = fetch(url, { cache: "no-cache" }).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      }).then(function (data) {
        var idx = buildSalonIndex(data);
        sidoCache[slug] = { promise: p, data: data, idx: idx };
        return idx;
      });
      sidoCache[slug] = { promise: p };
      p.catch(function () { delete sidoCache[slug]; });
      return p;
    }

    /* ----- 키워드 → 검색 조건 ----- */
    function querySpec(kw) {
      var q = nsp(kw);
      var qn = nrm(kw);
      if (!q) return { condition: "", tokens: [], label: "" };
      if (qn.indexOf("주차") !== -1) return { condition: "parking", tokens: [], label: q };
      if (qn.indexOf("1인") !== -1 || qn.indexOf("원장") !== -1 || qn.indexOf("프라이빗") !== -1) {
        return { condition: "solo", tokens: [], label: q };
      }
      var tokens = [];
      if (R10_SYNONYMS[qn]) {
        tokens = R10_SYNONYMS[qn].slice();
      } else {
        q.split(/\s+/).forEach(function (tok) {
          var t = nrm(tok);
          if (!t) return;
          if (tokens.indexOf(t) === -1) tokens.push(t);
          if (t.length >= 3 && /(펌|컷|관리|케어)$/.test(t)) {
            var base = t.replace(/(펌|컷|관리|케어)$/, "");
            if (base.length >= 2 && tokens.indexOf(base) === -1) tokens.push(base);
          }
        });
      }
      return { condition: "", tokens: tokens, label: q };
    }
    function scoreRec(rec, spec) {
      if (spec.condition === "parking") {
        var p = rec.s.parking || {};
        if (p.available && !/불가/.test(String(p.label || ""))) return p.free ? 30 : 20;
        return rec.hay.indexOf("주차") !== -1 ? 10 : 0;
      }
      if (spec.condition === "solo") {
        var sc = 0;
        var dc = rec.s.designers_count;
        if (dc != null && Number(dc) <= 1) sc += 20;
        if (/(1인|개인|단독|1:1)/.test(rec.hay)) sc += 20;
        if (rec.hay.indexOf("원장") !== -1) sc += 10;
        return sc;
      }
      var total = 0;
      for (var i = 0; i < spec.tokens.length; i++) {
        var t = spec.tokens[i];
        if (!t || rec.hay.indexOf(t) === -1) continue;
        total += 10;
        if (rec.stylesN.indexOf(t) !== -1) total += 20;
        if (rec.menusN.indexOf(t) !== -1) total += 12;
        if (rec.kwN.indexOf(t) !== -1) total += 8;
        if (rec.nameN.indexOf(t) !== -1) total += 6;
        if (rec.designN.indexOf(t) !== -1) total += 6;
        if (rec.introN.indexOf(t) !== -1) total += 4;
      }
      return total;
    }
    function matchSources(rec, spec) {
      var out = [];
      if (spec.condition === "parking") {
        var p = rec.s.parking || {};
        if (p.free) out.push("무료 주차");
        else if (p.available) out.push("주차 가능");
        else if (rec.hay.indexOf("주차") !== -1) out.push("주차 안내");
        return out;
      }
      if (spec.condition === "solo") {
        var dc = rec.s.designers_count;
        if (dc != null && Number(dc) <= 1) out.push("1인 원장");
        if (/(1인|개인|단독|1:1)/.test(rec.hay)) out.push("1인샵");
        if (rec.hay.indexOf("원장") !== -1) out.push("원장");
        return out;
      }
      function add(label) { if (out.indexOf(label) === -1) out.push(label); }
      var any = false;
      for (var i = 0; i < spec.tokens.length; i++) {
        var t = spec.tokens[i];
        if (!t || rec.hay.indexOf(t) === -1) continue;
        any = true;
        if (rec.stylesN.indexOf(t) !== -1) add("인기 시술");
        if (rec.menusN.indexOf(t) !== -1) add("메뉴");
        if (rec.kwN.indexOf(t) !== -1) add("방문자 키워드");
        if (rec.nameN.indexOf(t) !== -1) add("매장명");
        if (rec.designN.indexOf(t) !== -1) add("디자이너");
        if (rec.introN.indexOf(t) !== -1) add("소개");
      }
      if (any && !out.length) out.push("매장 정보");
      return out;
    }

    /* ----- TOP 10 계산 ----- */
    function computeRanking(idx, q) {
      var spec = querySpec(q.kw);
      var hasKw = !!spec.label;
      var pool = [];
      for (var i = 0; i < idx.list.length; i++) {
        var r = idx.list[i];
        if (q.sigungu && r.sigungu !== q.sigungu) continue;
        if (q.cat && r.cat !== q.cat) continue;
        pool.push(r);
      }
      var same = [], near = [];
      for (var j = 0; j < pool.length; j++) {
        if (q.dong) { if (pool[j].dong === q.dong) same.push(pool[j]); else near.push(pool[j]); }
        else same.push(pool[j]);
      }
      function rowify(rec, zone) {
        var sc = hasKw ? scoreRec(rec, spec) : 0;
        return { rec: rec, zone: zone, score: sc, matched: hasKw ? matchSources(rec, spec) : [], rank: 0 };
      }
      var rows = [];
      same.forEach(function (r) { rows.push(rowify(r, "same")); });
      near.forEach(function (r) { rows.push(rowify(r, "near")); });

      function matchOrder(a, b) {
        var am = a.score > 0 ? 0 : 1, bm = b.score > 0 ? 0 : 1;
        return am - bm;
      }
      function cmpCore(a, b) {
        if (hasKw) { var mo = matchOrder(a, b); if (mo) return mo; }
        if (a.zone !== b.zone) return a.zone === "same" ? -1 : 1;
        if (b.score !== a.score) return b.score - a.score;
        if (b.rec.review !== a.rec.review) return b.rec.review - a.rec.review;
        if (b.rec.rating !== a.rec.rating) return b.rec.rating - a.rec.rating;
        return a.rec.name.localeCompare(b.rec.name, "ko");
      }
      // 파트너 우선: 같은 동네 → 키워드 일치 → 우선순위 → 리뷰 순, 최대 5곳
      var partners = rows.filter(function (x) { return x.rec.partner; }).sort(function (a, b) {
        if (a.zone !== b.zone) return a.zone === "same" ? -1 : 1;
        if (hasKw) { var mo = matchOrder(a, b); if (mo) return mo; }
        if (b.score !== a.score) return b.score - a.score;
        if (a.rec.zp !== b.rec.zp) return a.rec.zp - b.rec.zp;
        if (b.rec.review !== a.rec.review) return b.rec.review - a.rec.review;
        return a.rec.name.localeCompare(b.rec.name, "ko");
      }).slice(0, 5);
      var partnerIds = {};
      partners.forEach(function (x) { partnerIds[x.rec.id] = true; });
      var rest = rows.filter(function (x) { return !partnerIds[x.rec.id]; }).sort(cmpCore);
      var items = partners.concat(rest).slice(0, 10);
      items.forEach(function (it, k) { it.rank = k + 1; });

      var sameMatched = 0, nearMatched = 0, nearUsed = 0, matchedTotal = 0;
      rows.forEach(function (x) { if (hasKw && x.score > 0) { matchedTotal++; if (x.zone === "same") sameMatched++; else nearMatched++; } });
      items.forEach(function (x) { if (x.zone === "near") nearUsed++; });
      var dongSeen = {}, dongNames = [];
      near.forEach(function (r) { if (r.dong && !dongSeen[r.dong]) { dongSeen[r.dong] = true; dongNames.push(r.dong); } });
      return { items: items, spec: spec, hasKw: hasKw, sameTotal: same.length, nearTotal: near.length,
               sameMatched: sameMatched, nearMatched: nearMatched, matchedTotal: matchedTotal,
               nearUsed: nearUsed, dongNames: dongNames };
    }

    /* ----- 결과 렌더링 ----- */
    function renderResult(res, q) {
      var where = regionText(q.sd, q.sg, q.dong);
      var catTxt = q.cat ? CAT_LABEL[q.cat] : "";
      if (!res.items.length) {
        resultEl.innerHTML = '<div class="r10-emptybox"><p><strong>' + esc(where) + '</strong>에는 아직 등록된 ' + esc(catTxt || "뷰티") + ' 매장이 없습니다.</p>' +
          '<p class="quiet small">' + (q.dong ? '다른 동네를 선택하거나, 동을 비우고 <strong>TOP 10 보기</strong>를 누르면 ' + esc(q.sg ? q.sg.n : "시/도") + ' 전체에서 찾아볼 수 있습니다.' : '다른 지역을 선택해 보세요.') + '</p></div>';
        return;
      }
      var subBits = [];
      subBits.push((q.dong ? q.dong : where) + " 매장 " + res.sameTotal + "곳");
      if (res.hasKw) {
        var shownMatched = res.nearUsed > 0 ? res.matchedTotal : res.sameMatched;
        subBits.push("‘" + q.kw + "’ 일치 " + shownMatched + "곳");
      }
      if (res.nearUsed) subBits.push("인근 지역 포함 " + res.nearUsed + "곳(" + res.dongNames.slice(0, 3).join(", ") + (res.dongNames.length > 3 ? " 외" : "") + ")");
      subBits.push("파트너 우선 · 키워드 일치도 · 리뷰·평점 순");
      var head = '<div class="r10-head"><p class="r10-summary"><strong>' + esc(where) + (q.kw ? " · " + esc(q.kw) : "") + '</strong> ' + (catTxt ? esc(catTxt) + " " : "") + 'TOP ' + res.items.length + '</p>' +
        '<p class="r10-sub">' + esc(subBits.join(" · ")) + '</p></div>';
      var warn = "";
      if (res.hasKw && res.matchedTotal === 0) {
        warn = '<p class="r10-warn">‘' + esc(q.kw) + '’ 키워드와 일치하는 매장 정보가 없어 리뷰·평점 순으로 보여드립니다.</p>';
      } else if (q.dong && res.nearUsed > 0) {
        warn = res.sameTotal === 0
          ? '<p class="r10-warn">' + esc(q.dong) + '에는 등록된 매장이 없어 같은 시/군/구의 인근 동네 매장을 보여드립니다.</p>'
          : '<p class="r10-warn">' + esc(q.dong) + '에서 찾은 매장이 10곳이 안 되어 같은 시/군/구의 인근 동네 매장을 더했습니다.</p>';
      }
      var listHtml = res.items.map(function (it) {
        var r = it.rec, s = r.s;
        var href = withRoot("p/" + r.cat + "/" + encodeURIComponent(s.id) + "/index.html");
        var zoneBadge = it.zone === "same"
          ? '<span class="badge badge-good">' + (q.dong ? "같은 동네 우선" : esc(q.sg ? q.sg.n : (q.sd ? q.sd.n : "선택 지역"))) + '</span>'
          : '<span class="badge">인근 지역 포함 · ' + esc(r.dong || "") + '</span>';
        var badges = (r.partner ? '<span class="tag-sponsored">SPONSORED</span>' : "") + zoneBadge;
        var meta = [esc(CAT_LABEL[r.cat] || "뷰티")];
        if (r.dong) meta.push(esc(r.dong));
        if (r.rating) meta.push("★ " + r.rating.toFixed(2).replace(/0$/, ""));
        if (r.review) meta.push("리뷰 " + r.review.toLocaleString("ko-KR") + "개");
        var metaLine = meta.join(" · ");
        // 핵심 비교 정보(가격대·주차·영업시간/휴무) 우선 노출 — 있는 항목만
        var price = s.price_summary || s.price_range || "";
        var factBits = [];
        if (price) factBits.push('<span class="r10-fact"><b>가격</b> ' + esc(price) + '</span>');
        var pf = parkingShortOf(s);
        if (pf) factBits.push('<span class="r10-fact"><b>주차</b> ' + esc(pf) + '</span>');
        var hrs = String(s.hours_brief || "").trim();
        if (hrs) factBits.push('<span class="r10-fact"><b>영업</b> ' + esc(hrs) + '</span>');
        var cl = closedOk(s.closed);
        if (cl) factBits.push('<span class="r10-fact"><b>휴무</b> ' + esc(cl) + '</span>');
        var factsLine = factBits.length ? '<span class="r10-facts">' + factBits.join("") + '</span>' : "";
        var matchLine = "";
        if (res.hasKw) {
          matchLine = it.score > 0
            ? '<span class="r10-match">' + esc(q.kw) + ' 일치 · ' + esc(it.matched.slice(0, 3).join("·")) + '</span>'
            : '<span class="r10-match is-off">키워드 일치 없음 · 리뷰·평점 순</span>';
        }
        var thumb = s.hero_image
          ? '<span class="r10-thumb"><img src="' + esc(s.hero_image) + '" alt="' + esc(r.name) + ' 대표 사진" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>'
          : '<span class="r10-thumb r10-thumb-empty" aria-hidden="true">' + esc((r.name || "?").slice(0, 1)) + '</span>';
        return '<li class="r10-item"><a class="r10-card" href="' + href + '">' +
          '<span class="r10-rank" aria-label="' + it.rank + '위">' + it.rank + '</span>' +
          thumb +
          '<span class="r10-body"><span class="r10-name-row"><strong class="r10-name">' + esc(r.name) + '</strong>' + badges + '</span>' +
          factsLine +
          '<span class="r10-meta">' + metaLine + '</span>' + matchLine + '</span>' +
          '<span class="r10-arrow" aria-hidden="true">→</span></a></li>';
      }).join("");
      resultEl.innerHTML = head + warn + '<ol class="r10-list">' + listHtml + '</ol>' +
        '<p class="r10-foot">파트너(SPONSORED) 매장은 같은 지역에서 우선 노출되며 최대 5곳까지입니다. 순위는 매장의 시술 메뉴·인기 시술·방문자 키워드·소개·태그 일치도와 리뷰 수·평점을 기준으로 실시간 계산합니다.</p>';
    }

    /* ----- 검색 실행 ----- */
    function trackSearch(sd, sg, dong, cat, kw, n) {
      try {
        if (typeof window.gtag === "function") {
          window.gtag("event", "beauty_ranking_search", {
            sido: sd ? sd.n : "", sigungu: sg ? sg.n : "", dong: dong || "",
            category: cat || "all", keyword: kw || "", result_count: n
          });
        }
      } catch (e) { /* noop */ }
    }

    function execute(source) {
      var sido = sidoSel.value;
      if (!sido) {
        setHint("시/도를 먼저 선택해 주세요. 시/도 → 시/군/구 → 동 순서로 고르면 됩니다.");
        pulseCascade();
        if (sidoSel.focus) sidoSel.focus();
        return;
      }
      var sd = findSido(sido);
      var sgSlug = sgSel ? sgSel.value : "";
      var sg = sgSlug ? findSg(sd, sgSlug) : null;
      var dong = dongSel ? dongSel.value : "";
      var kw = kwInput ? kwInput.value.trim() : "";
      var cat = activeCat || "";
      var seq = ++reqSeq;
      resultEl.innerHTML = '<p class="r10-loading">‘' + esc(regionText(sd, sg, dong)) + '’ 매장 정보를 불러오는 중…</p>';
      loadSido(sido).then(function (idx) {
        if (seq !== reqSeq) return;
        var res = computeRanking(idx, { sigungu: sg ? sg.n : "", dong: dong, cat: cat, kw: kw });
        renderResult(res, { sd: sd, sg: sg, dong: dong, cat: cat, kw: kw });
        setHint("");
        pushHistory({ sido: sido, sidoName: sd ? sd.n : "", sg: sgSlug, sgName: sg ? sg.n : "", dong: dong, cat: cat, kw: kw, ts: Date.now() });
        trackSearch(sd, sg, dong, cat, kw, res.items.length);
      }).catch(function () {
        if (seq !== reqSeq) return;
        resultEl.innerHTML = '<p class="r10-empty">지역 매장 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>';
      });
    }

    function setCat(cat) {
      activeCat = cat || "";
      catChips.forEach(function (c) {
        var on = (c.getAttribute("data-r10-cat") || "") === activeCat;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    function fromKeyword(label) {
      if (sidoSel.value) {
        execute("keyword");
      } else {
        setHint((label ? "‘" + label + "’ " : "") + "선택됨 — 시/도 → 시/군/구 → 동을 고르면 바로 TOP 10을 보여드립니다.");
        pulseCascade();
        if (sidoSel.focus) sidoSel.focus();
      }
      scrollToWidget();
    }

    /* ----- 이벤트 ----- */
    sidoSel.addEventListener("change", function () {
      var slug = sidoSel.value;
      buildSigungu(slug, "");
      if (dongSel) fillOptions(dongSel, "읍/면/동", []);
      setHint("");
      if (!slug) { resultEl.innerHTML = IDLE_HTML; return; }
      loadSido(slug).catch(function () { /* noop */ });
      var sd = findSido(slug);
      if (sd && (!sd.g.length || !sgSel)) execute("sido");
    });
    if (sgSel) sgSel.addEventListener("change", function () {
      buildDong(sidoSel.value, sgSel.value, "");
      setHint("");
      var sd = findSido(sidoSel.value);
      var sg = findSg(sd, sgSel.value);
      if (!sgSel.value) return;
      if (!sg || !sg.d || !sg.d.length) { execute("sg"); return; }
      if (kwInput && kwInput.value.trim()) execute("sg");
    });
    if (dongSel) dongSel.addEventListener("change", function () {
      setHint("");
      if (dongSel.value) execute("dong");
    });
    if (goBtn) goBtn.addEventListener("click", function () { execute("button"); });
    if (kwInput) kwInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); execute("button"); }
    });
    catChips.forEach(function (c) {
      c.addEventListener("click", function () {
        setCat(c.getAttribute("data-r10-cat") || "");
        if (sidoSel.value) execute("cat");
      });
    });
    quickChips.forEach(function (b) {
      b.addEventListener("click", function () {
        var k = b.getAttribute("data-r10-quick") || "";
        var c = b.getAttribute("data-qcat") || "";
        if (kwInput) kwInput.value = k;
        if (c) setCat(c);
        fromKeyword(k);
      });
    });
    themeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var kw = btn.getAttribute("data-kw") || "";
        var cat = btn.getAttribute("data-cat") || "";
        var label = btn.getAttribute("data-label") || kw;
        if (kwInput) kwInput.value = kw;
        setCat(cat);
        fromKeyword(label);
      });
    });
    if (recentChips) recentChips.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-r10-recent-idx]") : null;
      if (!b) return;
      var it = loadHistory()[parseInt(b.getAttribute("data-r10-recent-idx"), 10)];
      if (!it || !findSido(it.sido)) return;
      sidoSel.value = it.sido;
      buildSigungu(it.sido, it.sg || "");
      if (sgSel && it.sg) { sgSel.value = it.sg; buildDong(it.sido, it.sg, it.dong || ""); }
      if (dongSel && it.dong) dongSel.value = it.dong;
      setCat(it.cat || "");
      if (kwInput) kwInput.value = it.kw || "";
      setHint("");
      execute("recent");
      scrollToWidget();
    });
    if (recentClear) recentClear.addEventListener("click", function () { saveHistory([]); renderHistory(); });

    renderHistory();

    window.__RANK10 = {
      fromRankItem: function (cat, kw, label) {
        if (kwInput) kwInput.value = kw || "";
        setCat(cat || "");
        fromKeyword(label || kw || "");
      }
    };
  }

  /* ---------------- 랭킹 성별 탭 ---------------- */
  function initRankingTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".rank-tab[data-gender]"));
    if (!tabs.length) return;
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        var g = tab.getAttribute("data-gender");
        tabs.forEach(function (t) {
          var on = t === tab;
          t.classList.toggle("is-active", on);
          t.setAttribute("aria-selected", on ? "true" : "false");
        });
        Array.prototype.forEach.call(document.querySelectorAll(".rank-panel[data-rank-panel]"), function (p) {
          p.classList.toggle("is-active", p.getAttribute("data-rank-panel") === g);
        });
      });
    });
  }

  /* ---------------- /kr/ 계단식 지역 선택 → 이동 ---------------- */
  function initKrNavigator() {
    var picker = document.getElementById("region-picker");
    if (!picker) return;
    var tree = regionTree();
    if (!tree.length) return;
    var cs = cascadeSelects(picker);
    if (!cs.sido) return;
    var links = Array.prototype.slice.call(picker.querySelectorAll("[data-kr-go]"));
    var cats = ["hair", "nail", "skin"];

    fillOptions(cs.sido, "시/도 선택", tree.map(function (s) { return { v: s.s, t: s.n }; }));
    cs.sido.addEventListener("change", function () {
      var sd = findSido(tree, cs.sido.value);
      fillOptions(cs.sg, sd ? sd.n + " 시/군/구" : "시/군/구", sd ? sd.g.map(function (g) { return { v: g.s, t: g.n + " (" + (g.c[0] + g.c[1] + g.c[2]) + "곳)" }; }) : []);
      fillOptions(cs.dong, "동", []);
      updateLinks();
    });
    cs.sg.addEventListener("change", function () {
      var sd = findSido(tree, cs.sido.value);
      var sg = findSg(sd, cs.sg.value);
      fillOptions(cs.dong, sg ? sg.n + " 읍/면/동" : "동", sg ? (sg.d || []).map(function (d) { return { v: d, t: d }; }) : []);
      updateLinks();
    });
    if (cs.dong) cs.dong.addEventListener("change", updateLinks);

    function updateLinks() {
      var sd = findSido(tree, cs.sido.value);
      var sg = findSg(sd, cs.sg.value);
      var dong = cs.dong ? cs.dong.value : "";
      var hint = picker.querySelector(".kr-go-hint");
      if (!sg) {
        links.forEach(function (a) { a.hidden = true; a.removeAttribute("href"); });
        if (hint) hint.hidden = false;
        return;
      }
      if (hint) hint.hidden = true;
      links.forEach(function (a) {
        var c = a.getAttribute("data-kr-go");
        var idx = cats.indexOf(c);
        var n = idx >= 0 ? (sg.c && sg.c[idx]) || 0 : 0;
        if (!n) { a.hidden = true; a.removeAttribute("href"); return; }
        var href = "../" + sd.s + "/" + sg.s + "/" + c + "/index.html";
        if (dong) href += "?dong=" + encodeURIComponent(dong);
        a.href = href;
        a.hidden = false;
        a.textContent = ({ hair: "미용실", nail: "네일", skin: "피부" }[c] || c) + " 보기 (" + n + "곳) →";
      });
    }
  }

  /* ---------------- /partner/ 5슬롯 비공개 실시간 잔여 조회 ---------------- */
  function initSlotCheck() {
    var panel = document.querySelector("[data-slot-check]");
    if (!panel) return;
    var tree = sortSlotTree(Array.isArray(window.__SLOT_TREE) ? window.__SLOT_TREE : []);
    if (!tree.length) return;
    var cs = cascadeSelects(panel);
    var catBtns = Array.prototype.slice.call(panel.querySelectorAll("[data-slot-cat]"));
    var resultEl = panel.querySelector("[data-slot-result]");
    var activeCat = "hair";
    var CAT_LABEL = { hair: "미용실", nail: "네일", skin: "피부·에스테틱" };
    var SLOT = 5;

    fillOptions(cs.sido, "시/도 선택", tree.map(function (s) { return { v: s.s, t: s.n }; }));

    function findTreeSido(slug) { for (var i = 0; i < tree.length; i++) if (tree[i].s === slug) return tree[i]; return null; }
    function findTreeSg(sd, slug) { if (!sd) return null; for (var i = 0; i < sd.g.length; i++) if (sd.g[i].s === slug) return sd.g[i]; return null; }
    function allDongs(sg) {
      var seen = {}, out = [];
      if (!sg) return out;
      Object.keys(sg.c || {}).forEach(function (c) {
        Object.keys((sg.c[c] && sg.c[c].dongs) || {}).forEach(function (d) {
          if (!seen[d]) { seen[d] = true; out.push({ v: d, t: d }); }
        });
      });
      out.sort(function (a, b) { return cmpKo(a.t, b.t); });
      return out;
    }

    cs.sido.addEventListener("change", function () {
      var sd = findTreeSido(cs.sido.value);
      fillOptions(cs.sg, sd ? sd.n + " 시/군/구" : "시/군/구", sd ? sd.g.map(function (g) { return { v: g.s, t: g.n }; }) : []);
      fillOptions(cs.dong, "동", []);
      render();
    });
    cs.sg.addEventListener("change", function () {
      var sd = findTreeSido(cs.sido.value);
      var sg = findTreeSg(sd, cs.sg.value);
      fillOptions(cs.dong, sg ? sg.n + " 읍/면/동" : "동", allDongs(sg));
      render();
    });
    if (cs.dong) cs.dong.addEventListener("change", render);
    catBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        activeCat = b.getAttribute("data-slot-cat") || "hair";
        catBtns.forEach(function (x) { x.classList.toggle("is-active", x === b); });
        render();
      });
    });

    function render() {
      if (!resultEl) return;
      var sd = findTreeSido(cs.sido.value);
      var sg = findTreeSg(sd, cs.sg.value);
      var dong = cs.dong ? cs.dong.value : "";
      if (!sd || !sg || !dong) {
        resultEl.innerHTML = '<p class="slot-empty">지역(시/도 → 시/군/구 → 동)과 카테고리를 선택하면 현재 입점 현황과 남은 자리를 바로 확인할 수 있습니다.</p>';
        return;
      }
      var catData = sg.c && sg.c[activeCat];
      var pair = catData && catData.dongs ? catData.dongs[dong] : null;
      var catLabel = CAT_LABEL[activeCat] || activeCat;
      if (!pair) {
        resultEl.innerHTML = '<p class="slot-empty">' + sd.n + " " + sg.n + " " + dong + "에는 아직 등록된 " + catLabel + ' 매장이 없습니다. 다른 동네나 카테고리를 선택해 보세요.</p>';
        return;
      }
      var K = pair[0] || 0, N = pair[1] || 0;
      var remaining = Math.max(0, SLOT - N);
      var state = N >= SLOT ? "full" : (N >= 3 ? "tight" : "open");
      var stateLabel = state === "full" ? "마감" : (state === "tight" ? "마감 임박" : "여유");
      var dots = "";
      for (var i = 0; i < SLOT; i++) dots += '<span class="slot-dot' + (i < N ? " is-taken" : "") + '"></span>';
      var big = N >= SLOT
        ? "마감 · 추가 입점 불가"
        : "현재 " + N + " / " + SLOT + "곳 입점 · 남은 자리 <em>" + remaining + "곳</em>";
      var scarcity = "이 동네 등록 매장 <strong>" + K + "곳</strong> 중 상위 추천 자리는 <strong>딱 " + SLOT + "곳</strong>만 운영합니다. " +
        (N >= SLOT
          ? "이미 " + SLOT + "곳이 모두 차서 같은 동네·카테고리에는 추가 입점이 불가합니다."
          : "지금 입점하면 " + dong + " " + catLabel + " 상위 추천 자리를 선점할 수 있습니다.");
      var cta = N >= SLOT
        ? '<a class="btn btn-outline" href="#contact">대기 접수 문의 →</a><span class="slot-note">5곳 마감 · 추가 입점 불가 (대기 접수만 가능)</span>'
        : '<a class="btn btn-primary" href="#contact">지금 입점 상담 신청 →</a>';
      resultEl.innerHTML =
        '<div class="slot-head"><span class="slot-where">' + sd.n + " " + sg.n + " " + dong + " · " + catLabel + '</span>' +
        '<span class="slot-badge is-' + state + '">' + stateLabel + "</span></div>" +
        '<p class="slot-big">' + big + "</p>" +
        '<div class="slot-dots" aria-hidden="true">' + dots + "</div>" +
        '<p class="slot-scarcity">' + scarcity + "</p>" +
        '<p class="slot-note">현재 입점 ' + N + "곳 · 남은 자리 " + remaining + "곳 · 매장명·연락처는 비공개로 숫자만 표시합니다.</p>" +
        '<div class="slot-cta-row">' + cta + "</div>" +
        '<div class="slot-preview"><div class="slot-preview-label">상단 노출 미리보기 · 경쟁 매장 이름 없는 가상 카드</div>' +
        '<div class="slot-preview-card"><span class="tag-sponsored">SPONSORED</span>' +
        '<span class="slot-preview-name">[내 매장명 예시]</span>' +
        '<span class="slot-preview-meta">' + sd.sh + " " + sg.n + " " + dong + " · " + catLabel + " · ★ 4.9 · 리뷰 128</span>" +
        '<span class="slot-preview-promo">프로모션 문구·주차 꿀팁·우선 예약 버튼이 이 자리에 함께 노출됩니다</span></div></div>';
    }
    render();
  }

  /* ---------------- 추천 카테고리(가이드) 페이지: 세부 시술 필터·재정렬 ---------------- */
  function initGuideFilter() {
    var root = document.querySelector("[data-guide-filter]");
    if (!root) return;
    var list = document.querySelector(".guide-list");
    if (!list) return;
    var items = Array.prototype.slice.call(list.querySelectorAll(".guide-item"));
    var chips = Array.prototype.slice.call(root.querySelectorAll("[data-guide-svc-chip]"));
    var sortSel = root.querySelector("[data-guide-sort]");
    var activeSvc = "";

    function apply() {
      var visible = [];
      items.forEach(function (el) {
        var has = !activeSvc || parseAttrList(el.getAttribute("data-svc")).indexOf(activeSvc) !== -1;
        el.classList.toggle("is-flt-hidden", !has);
        if (has) visible.push(el);
      });
      var mode = sortSel ? sortSel.value : "default";
      if (mode === "svc") {
        visible.sort(function (a, b) {
          return (parseInt(b.getAttribute("data-svc-n") || "0", 10) - parseInt(a.getAttribute("data-svc-n") || "0", 10)) ||
            (parseInt(a.getAttribute("data-order") || "0", 10) - parseInt(b.getAttribute("data-order") || "0", 10));
        });
      } else {
        visible.sort(function (a, b) {
          return parseInt(a.getAttribute("data-order") || "0", 10) - parseInt(b.getAttribute("data-order") || "0", 10);
        });
      }
      // DOM 순서: 보이는 항목을 정렬 순서대로 재배치 (숨긴 항목은 그대로 둠)
      visible.forEach(function (el) { list.appendChild(el); });
      items.forEach(function (el) { if (hasClass(el, "is-flt-hidden")) list.appendChild(el); });
      visible.forEach(function (el, i) {
        var rk = el.querySelector(".guide-rank");
        if (rk) rk.textContent = String(i + 1);
      });
      items.forEach(function (el) {
        if (!hasClass(el, "is-flt-hidden")) return;
        var rk = el.querySelector(".guide-rank");
        if (rk) rk.textContent = el.getAttribute("data-order") || "";
      });
    }

    chips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var key = chip.getAttribute("data-guide-svc-chip") || "";
        activeSvc = activeSvc === key ? "" : key;
        chips.forEach(function (c) {
          var on = (c.getAttribute("data-guide-svc-chip") || "") === activeSvc;
          c.classList.toggle("is-active", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
        apply();
      });
    });
    if (sortSel) sortSel.addEventListener("change", apply);
  }

  /* ---------------- 매장 상세: 라이트박스 ---------------- */
  var lbState = { overlay: null, img: null, cap: null, count: null, prev: null, next: null, items: [], idx: 0 };

  function lbItems(el) {
    var all = Array.prototype.slice.call(document.querySelectorAll("[data-lb-item]"));
    var group = el && el.getAttribute ? (el.getAttribute("data-lb-group") || "") : "";
    if (!group) {
      // 그룹이 없는 사진(예: 디자이너 모달 사진)은 서로끼리만 넘긴다.
      return all.filter(function (x) { return !(x.getAttribute("data-lb-group") || ""); });
    }
    return all.filter(function (x) { return x.getAttribute("data-lb-group") === group; });
  }
  function ensureLightbox() {
    if (lbState.overlay) return;
    var ov = document.createElement("div");
    ov.className = "lb-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "사진 크게 보기");
    ov.innerHTML =
      '<div class="lb-stage">' +
      '<div class="lb-cap"></div>' +
      '<button type="button" class="lb-btn lb-close" aria-label="닫기">✕</button>' +
      '<button type="button" class="lb-btn lb-prev" aria-label="이전 사진">‹</button>' +
      '<img class="lb-img" alt="">' +
      '<button type="button" class="lb-btn lb-next" aria-label="다음 사진">›</button>' +
      '<div class="lb-count"></div>' +
      "</div>";
    document.body.appendChild(ov);
    lbState.overlay = ov;
    lbState.img = ov.querySelector(".lb-img");
    lbState.cap = ov.querySelector(".lb-cap");
    lbState.count = ov.querySelector(".lb-count");
    lbState.prev = ov.querySelector(".lb-prev");
    lbState.next = ov.querySelector(".lb-next");

    ov.querySelector(".lb-close").addEventListener("click", closeLightbox);
    lbState.prev.addEventListener("click", function (e) { e.stopPropagation(); lbStep(-1); });
    lbState.next.addEventListener("click", function (e) { e.stopPropagation(); lbStep(1); });
    ov.addEventListener("click", function (e) {
      if (e.target === ov || (e.target.classList && e.target.classList.contains("lb-stage"))) closeLightbox();
    });
    document.addEventListener("keydown", function (e) {
      if (!lbState.overlay || !lbState.overlay.classList.contains("is-open")) return;
      if (e.key === "Escape") { closeLightbox(); }
      else if (e.key === "ArrowLeft") { lbStep(-1); }
      else if (e.key === "ArrowRight") { lbStep(1); }
    });
    var sx = 0, sy = 0, tracking = false;
    ov.addEventListener("touchstart", function (e) {
      if (!e.touches || !e.touches.length) return;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
    }, { passive: true });
    ov.addEventListener("touchend", function (e) {
      if (!tracking || !e.changedTouches || !e.changedTouches.length) return;
      tracking = false;
      var dx = e.changedTouches[0].clientX - sx;
      var dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        lbStep(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }
  function lbShow(i) {
    var items = lbState.items;
    if (!items.length) return;
    lbState.idx = ((i % items.length) + items.length) % items.length;
    var el = items[lbState.idx];
    var src = el.getAttribute("data-lb-src") || el.getAttribute("href") || "";
    var img = el.querySelector("img");
    if (!src && img) src = img.getAttribute("src") || "";
    var cap = el.getAttribute("data-lb-cap") || (img && img.getAttribute("alt")) || "";
    lbState.img.src = src;
    lbState.img.alt = cap || "사진";
    lbState.cap.textContent = cap || "";
    lbState.count.textContent = (lbState.idx + 1) + " / " + items.length;
    lbState.prev.style.display = items.length > 1 ? "" : "none";
    lbState.next.style.display = items.length > 1 ? "" : "none";
  }
  function lbStep(d) { lbShow(lbState.idx + d); }
  function openLightbox(el) {
    ensureLightbox();
    lbState.items = lbItems(el);
    var idx = lbState.items.indexOf(el);
    lbShow(idx < 0 ? 0 : idx);
    lbState.overlay.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }
  function closeLightbox() {
    if (!lbState.overlay) return;
    lbState.overlay.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  /* ---------------- 매장 상세: 디자이너 모달 / 길찾기 / 영업 배지 / 복사 / 공유 ---------------- */
  function initDetail() {
    var main = document.querySelector("main.detail");
    if (!main) return;

    // 1) 라이트박스 연동 (대표/갤러리/인기시술/이벤트 이미지 모두 같은 그룹)
    document.addEventListener("click", function (e) {
      if (!(e.target && e.target.closest)) return;
      var lb = e.target.closest("[data-lb-item]");
      if (!lb) return;
      if (e.preventDefault) e.preventDefault();
      openLightbox(lb);
    });

    // 2) 실시간 영업 중 / 휴무일 배지
    var openEl = main.querySelector(".open-badge[data-hours]");
    if (openEl) {
      try {
        var hours = JSON.parse(openEl.getAttribute("data-hours") || "{}");
        var days = ["일", "월", "화", "수", "목", "금", "토"];
        var now = new Date();
        var dkey = days[now.getDay()];
        var v = String(hours[dkey] || "").replace(/–/g, "-").trim();
        var txtEl = openEl.querySelector("[data-open-text]");
        var cls = "";
        var txt = "영업시간 미확인";
        var m = v.match(/^(\d{1,2}):(\d{2})\s*[-~]\s*(\d{1,2}):(\d{2})$/);
        if (v && v.indexOf("휴무") !== -1) {
          cls = "is-closed"; txt = "오늘 휴무 (" + dkey + ")";
        } else if (m) {
          var sh = parseInt(m[1], 10), sm = parseInt(m[2], 10), eh = parseInt(m[3], 10), em = parseInt(m[4], 10);
          var endH = eh === 0 ? 24 : eh;
          var nowMin = now.getHours() * 60 + now.getMinutes();
          var startMin = sh * 60 + sm, endMin = endH * 60 + em;
          var pad = function (n) { return (n < 10 ? "0" : "") + n; };
          var startTxt = pad(sh) + ":" + pad(sm), endTxt = pad(eh) + ":" + pad(em);
          if (nowMin < startMin) { cls = "is-before"; txt = "영업 전 · " + startTxt + " 오픈"; }
          else if (nowMin < endMin) { cls = "is-open"; txt = "영업 중 · " + endTxt + "까지"; }
          else { cls = "is-closed"; txt = "오늘 영업 종료 (" + startTxt + "–" + endTxt + ")"; }
        }
        if (txtEl) txtEl.textContent = txt;
        openEl.classList.add(cls);
      } catch (e) { /* noop */ }
    }

    // 3) 원터치 복사 + 토스트
    document.addEventListener("click", function (e) {
      if (!(e.target && e.target.closest)) return;
      var btn = e.target.closest("[data-copy]");
      if (!btn) return;
      var val = btn.getAttribute("data-copy") || "";
      var label = btn.getAttribute("data-copy-label") || "내용";
      copyText(val).then(function (ok) {
        uiToast(ok ? label + "를 복사했습니다" : "복사에 실패했습니다. 길게 눌러 복사해 주세요.");
      });
    });

    // 4) 공유하기 (Web Share API + 클립보드 폴백)
    var shareBtn = main.querySelector("[data-share]");
    if (shareBtn) {
      shareBtn.addEventListener("click", function () {
        var title = main.getAttribute("data-share-title") || document.title;
        var url = main.getAttribute("data-share-url") || location.href;
        if (navigator.share) {
          navigator.share({ title: title, text: title, url: url }).catch(function () { /* cancelled */ });
        } else {
          copyText(url).then(function (ok) {
            uiToast(ok ? "링크를 복사했습니다" : "공유 링크: " + url);
          });
        }
      });
    }

    // 5) 모달 공용 헬퍼
    function makeModal(innerHTML) {
      var ov = document.createElement("div");
      ov.className = "modal-overlay";
      ov.setAttribute("role", "dialog");
      ov.setAttribute("aria-modal", "true");
      ov.innerHTML = '<div class="modal-card"><button type="button" class="modal-close" aria-label="닫기">✕</button>' + innerHTML + "</div>";
      document.body.appendChild(ov);
      function close() { ov.classList.remove("is-open"); document.body.style.overflow = ""; ov.remove(); }
      ov.querySelector(".modal-close").addEventListener("click", close);
      ov.addEventListener("click", function (e) { if (e.target === ov) close(); });
      document.addEventListener("keydown", function onKey(e) {
        if (e.key === "Escape") { document.removeEventListener("keydown", onKey); close(); }
      });
      ov.classList.add("is-open");
      document.body.style.overflow = "hidden";
      return ov;
    }
    function escHtml(s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
      });
    }

    // 6) 디자이너 클릭 → 상세 모달 (직급·소개·전문 시술 + 연관 시술 사진 + 예약/전화)
    var dData = [];
    var dScript = document.getElementById("designer-data");
    if (dScript) {
      try { dData = JSON.parse(dScript.textContent || "[]") || []; } catch (e) { dData = []; }
    }
    function openDesigner(idx) {
      var d = dData[idx];
      if (!d) return;
      var tags = "";
      if (d.position) tags += '<span class="badge badge-accent">' + escHtml(d.position) + "</span>";
      (d.styles || []).forEach(function (x) { tags += '<span class="badge">' + escHtml(x) + "</span>"; });
      var avatar = d.image
        ? '<span class="dm-photo"><img src="' + escHtml(d.image) + '" alt="' + escHtml(d.name) + ' 프로필 사진" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>'
        : '<span class="dm-photo"><span class="designer-avatar-empty">' + escHtml((d.name || "?").slice(0, 1)) + "</span></span>";
      var photos = "";
      (d.photos || []).forEach(function (p) {
        photos += '<a class="dm-photo-item" href="' + escHtml(p.image) + '" data-lb-item data-lb-src="' + escHtml(p.image) + '" data-lb-cap="' + escHtml((p.name || d.name) + " · " + d.name) + '">' +
          '<img src="' + escHtml(p.image) + '" alt="' + escHtml(p.name || "") + '" loading="lazy" referrerpolicy="no-referrer"></a>';
      });
      var actions = "";
      if (d.booking) actions += '<a class="btn btn-primary" href="' + escHtml(d.booking) + '" target="_blank" rel="noopener nofollow">예약하기</a>';
      if (d.instagram) actions += '<a class="btn btn-soft dm-insta" href="' + escHtml(d.instagram) + '" target="_blank" rel="noopener nofollow">📸 인스타그램 보기 →</a>';
      if (d.phone_tel) actions += '<a class="btn" href="tel:' + escHtml(d.phone_tel) + '">전화 연결</a>';
      if (d.naver) actions += '<a class="btn btn-soft" href="' + escHtml(d.naver) + '" target="_blank" rel="noopener nofollow">네이버에서 보기</a>';
      var html =
        '<div class="dm-top">' + avatar + '<div><h2 class="dm-name">' + escHtml(d.name) + '</h2><div class="dm-pos">' + tags + "</div></div></div>" +
        (d.desc ? '<p class="dm-desc">' + escHtml(d.desc) + "</p>" : '<p class="dm-desc quiet">소개 글이 등록되어 있지 않습니다.</p>') +
        (photos ? '<p class="dm-sub">연관 시술·스타일 사진</p><div class="dm-photos">' + photos + "</div>" : "") +
        (d.style_count ? '<p class="slot-note">스타일 사진 ' + escHtml(d.style_count) + "장 등록</p>" : "") +
        '<div class="dm-actions">' + (actions || '<span class="quiet small">예약·전화 정보가 등록되어 있지 않습니다.</span>') + "</div>";
      makeModal(html);
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-designer-idx]"), function (card) {
      card.addEventListener("click", function (e) {
        if (e.target && e.target.closest && e.target.closest("a")) return;
        openDesigner(parseInt(card.getAttribute("data-designer-idx"), 10));
      });
      card.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target && e.target.closest && e.target.closest("a")) return;
          e.preventDefault();
          openDesigner(parseInt(card.getAttribute("data-designer-idx"), 10));
        }
      });
    });

    // 7) 길찾기 시트 (네이버지도 / 카카오맵)
    var mapBtns = Array.prototype.slice.call(document.querySelectorAll("[data-open-map]"));
    mapBtns.forEach(function (b) {
      b.addEventListener("click", function () {
        var nv = main.getAttribute("data-naver-map") || "";
        var kk = main.getAttribute("data-kakao-map") || "";
        var html = '<h2 class="dm-name">길찾기</h2><p class="dm-desc">' + escHtml(main.getAttribute("data-name") || "") + " 위치로 지도 앱에서 바로 길을 찾아갑니다.</p>" +
          '<div class="map-opts">' +
          (nv ? '<a class="btn btn-primary" href="' + escHtml(nv) + '" target="_blank" rel="noopener">네이버 지도로 길찾기</a>' : "") +
          (kk ? '<a class="btn btn-soft" href="' + escHtml(kk) + '" target="_blank" rel="noopener">카카오맵으로 길찾기</a>' : "") +
          "</div>";
        makeModal(html);
      });
    });
    // 8) 소식·이벤트 더보기 토글 (기본 2건 노출, 3건 이상이면 펼치고 접기)
    var feedList = main.querySelector("[data-feed-list]");
    var feedMore = main.querySelector("[data-feed-more]");
    if (feedList && feedMore) {
      feedMore.addEventListener("click", function () {
        var open = feedList.classList.toggle("is-expanded");
        feedMore.setAttribute("aria-expanded", open ? "true" : "false");
        var total = feedMore.getAttribute("data-total") || "";
        feedMore.textContent = open ? "소식 접기" : "소식 더보기 (총 " + total + "건)";
      });
    }
  }

  /* ---------------- 카테고리 전용 페이지 (/hair/ · /nail/ · /skin/) ---------------- */
  // 지역 계단식 선택 + 시술 검색/대표 시술 칩 → data/cards/{sido}.json(전국은 all.json)을
  // 불러와 매칭·리뷰·평점 순으로 TOP 10 배지 + 페이지네이션으로 결과를 그린다.
  function initCategoryPage(root) {
    var cfg = window.__CAT_PAGE || {};
    var cat = cfg.cat || root.getAttribute("data-cat") || "";
    var listEl = document.querySelector("[data-cat-list]");
    if (!listEl) return;
    var pagerEl = document.querySelector("[data-cat-pager]");
    var summaryEl = document.querySelector("[data-cat-summary]");
    var warnEl = document.querySelector("[data-cat-warn]");
    var countEl = root.querySelector("[data-cat-count]");
    var hintEl = root.querySelector("[data-cat-hint]");
    var statusEl = root.querySelector("[data-cat-status]");
    var kwInput = root.querySelector("[data-cat-kw]");
    var goBtn = root.querySelector("[data-cat-go]");
    var sortSel = root.querySelector("[data-cat-sort]");
    var svcChips = Array.prototype.slice.call(root.querySelectorAll("[data-cat-svc]"));
    var cs = cascadeSelects(root);
    var tree = regionTree();
    var syn = cfg.syn || {};
    var CAT_LABEL = cfg.label || ({ hair: "미용실", nail: "네일샵", skin: "피부·에스테틱" }[cat] || "뷰티");
    var PAGE_SIZE = 12;
    var IDLE_HTML = listEl.innerHTML;

    var activeSido = "", activeSigungu = "", activeDong = "", activeKw = "";
    var curKey = "", curList = null, curPage = 1, reqSeq = 0, searchTimer = null, lastTotal = 0;
    var cache = {};

    function setStatus(msg) {
      if (!statusEl) return;
      statusEl.hidden = !msg;
      statusEl.textContent = msg || "";
    }
    function setWarn(msg) {
      if (!warnEl) return;
      warnEl.hidden = !msg;
      warnEl.textContent = msg || "";
    }
    function findSido(slug) { for (var i = 0; i < tree.length; i++) if (tree[i].s === slug) return tree[i]; return null; }
    function findSg(sd, slug) { if (!sd) return null; for (var i = 0; i < sd.g.length; i++) if (sd.g[i].s === slug) return sd.g[i]; return null; }

    /* ----- 계단식 지역 선택 ----- */
    function buildSg(sidoSlug) {
      if (!cs.sg) return;
      var sd = findSido(sidoSlug);
      fillOptions(cs.sg, sd ? sd.n + " 시/군/구" : "시/군/구", sd ? sd.g.map(function (g) { return { v: g.s, t: g.n + " (" + g.c + "곳)" }; }) : []);
      if (cs.dong) fillOptions(cs.dong, "읍/면/동", []);
    }
    function buildDong(sidoSlug, sgSlug) {
      if (!cs.dong) return;
      var sd = findSido(sidoSlug);
      var sg = findSg(sd, sgSlug);
      fillOptions(cs.dong, sg ? sg.n + " 읍/면/동" : "읍/면/동", sg ? (sg.d || []).map(function (d) { return { v: d, t: d }; }) : []);
    }
    if (cs.sido) {
      fillOptions(cs.sido, "시/도 선택", tree.map(function (s) { return { v: s.s, t: s.n }; }));
      cs.sido.addEventListener("change", function () {
        activeSido = cs.sido.value; activeSigungu = ""; activeDong = "";
        buildSg(activeSido);
        if (activeSido) runSearch("region");
        else showIdle();
      });
      if (cs.sg) cs.sg.addEventListener("change", function () {
        activeSigungu = cs.sg.value; activeDong = "";
        buildDong(activeSido, activeSigungu);
        if (activeSido) runSearch("region");
      });
      if (cs.dong) cs.dong.addEventListener("change", function () {
        activeDong = cs.dong.value;
        if (activeSido) runSearch("region");
      });
    }

    /* ----- 카드 데이터 로드 (해당 카테고리만) ----- */
    function loadCards(key) {
      if (cache[key]) return cache[key];
      var url = withRoot("data/cards/" + key + ".json");
      var p = fetch(url, { cache: "no-cache" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (data) {
          var arr = (data && data.salons) || [];
          var out = [];
          for (var i = 0; i < arr.length; i++) {
            if (arr[i].cat !== cat) continue;
            prepareCardRecord(arr[i], out.length);
            out.push(arr[i]);
          }
          return out;
        });
      p.catch(function () { delete cache[key]; });
      cache[key] = p;
      return p;
    }

    /* ----- 키워드 → 검색 토큰 ----- */
    function keywordTokens(label) {
      var raw = String(label || "").trim();
      if (!raw) return [];
      var flatAll = raw.toLowerCase().replace(/\s+/g, "");
      var tokens = [];
      function add(t) { t = String(t || "").toLowerCase().replace(/\s+/g, ""); if (t && tokens.indexOf(t) === -1) tokens.push(t); }
      if (syn[flatAll]) {
        syn[flatAll].forEach(add);
      } else {
        raw.split(/\s+/).forEach(function (tok) {
          add(tok);
          var t = tok.toLowerCase().replace(/\s+/g, "");
          if (t.length >= 3 && /(펌|컷|관리|케어)$/.test(t)) {
            var base = t.replace(/(펌|컷|관리|케어)$/, "");
            if (base.length >= 2) add(base);
          }
        });
      }
      return tokens;
    }
    function scoreRec(r, tokens) {
      var total = 0;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t || r._hayN.indexOf(t) === -1) continue;
        total += 10;
        if (r._stylesN.indexOf(t) !== -1) total += 20;
        if (r._menusN.indexOf(t) !== -1) total += 12;
        if (r._kwN.indexOf(t) !== -1) total += 8;
        if (r._nameN.indexOf(t) !== -1) total += 6;
        if (r._desN.indexOf(t) !== -1) total += 6;
      }
      return total;
    }
    function matchLabels(r, tokens) {
      var out = [];
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i];
        if (!t || r._hayN.indexOf(t) === -1) continue;
        if (r._stylesN.indexOf(t) !== -1) out.push("인기 시술");
        if (r._menusN.indexOf(t) !== -1) out.push("메뉴");
        if (r._kwN.indexOf(t) !== -1) out.push("방문자 키워드");
        if (r._nameN.indexOf(t) !== -1) out.push("매장명");
        if (r._desN.indexOf(t) !== -1) out.push("디자이너");
      }
      var uniq = [];
      out.forEach(function (x) { if (uniq.indexOf(x) === -1) uniq.push(x); });
      return uniq;
    }

    function currentPool() {
      var out = [];
      if (!curList) return out;
      for (var i = 0; i < curList.length; i++) {
        var r = curList[i];
        if (activeSigungu && r.sgs !== activeSigungu) continue;
        if (activeDong && r.area !== activeDong) continue;
        out.push(r);
      }
      return out;
    }

    function sortRows(rows, useKw) {
      var mode = sortSel ? sortSel.value : "rank";
      rows.sort(function (a, b) {
        var pa = a.r.partner ? 0 : 1, pb = b.r.partner ? 0 : 1;
        if (pa !== pb) return pa - pb;
        if (mode === "reviews") return ((b.r.rev || 0) - (a.r.rev || 0)) || ((b.r.score || 0) - (a.r.score || 0)) || (a.r._i - b.r._i);
        if (mode === "rating") return ((b.r.score || 0) - (a.r.score || 0)) || ((b.r.rev || 0) - (a.r.rev || 0)) || (a.r._i - b.r._i);
        if (mode === "name") return String(a.r.name || "").localeCompare(String(b.r.name || ""), "ko") || (a.r._i - b.r._i);
        // 추천순: 시술 매칭 → 리뷰 → 평점 → 이름
        if (useKw && b.sc !== a.sc) return b.sc - a.sc;
        if ((b.r.rev || 0) !== (a.r.rev || 0)) return (b.r.rev || 0) - (a.r.rev || 0);
        if ((b.r.score || 0) !== (a.r.score || 0)) return (b.r.score || 0) - (a.r.score || 0);
        return String(a.r.name || "").localeCompare(String(b.r.name || ""), "ko");
      });
    }

    function rankCardHtml(r, rank, kwHit) {
      var inner = recCardHtml(r);
      var top = '<div class="cat-rank-line' + (rank <= 10 ? ' is-top' : '') + '">' +
        '<span class="cat-rank" aria-label="' + rank + '위">' + rank + '</span>' +
        (rank <= 10 ? '<span class="badge badge-top10">TOP 10</span>' : '') +
        (kwHit ? '<span class="cat-match">' + escHtml(kwHit) + '</span>' : '') +
        '</div>';
      return inner.replace(/^(<article[^>]*>)/, "$1" + top);
    }

    function pagerNumbers(cur, total) {
      var out = [1];
      for (var n = cur - 2; n <= cur + 2; n++) if (n > 1 && n < total) out.push(n);
      if (total > 1) out.push(total);
      var uniq = [];
      out.forEach(function (x) { if (uniq.indexOf(x) === -1) uniq.push(x); });
      uniq.sort(function (a, b) { return a - b; });
      var seq = [];
      for (var i = 0; i < uniq.length; i++) {
        if (i && uniq[i] - uniq[i - 1] > 1) seq.push(0);
        seq.push(uniq[i]);
      }
      return seq;
    }

    function renderPager(total, page, totalPages) {
      if (!pagerEl) return;
      if (!total || totalPages <= 1) { pagerEl.innerHTML = ""; return; }
      var btns = [];
      btns.push('<button type="button" class="cat-page-btn" data-cat-page="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + ' aria-label="이전 페이지">‹ 이전</button>');
      pagerNumbers(page, totalPages).forEach(function (n) {
        if (!n) { btns.push('<span class="cat-page-gap" aria-hidden="true">…</span>'); return; }
        btns.push('<button type="button" class="cat-page-btn' + (n === page ? ' is-active' : '') + '" data-cat-page="' + n + '"' + (n === page ? ' aria-current="page"' : '') + '>' + n + '</button>');
      });
      btns.push('<button type="button" class="cat-page-btn" data-cat-page="' + (page + 1) + '"' + (page >= totalPages ? ' disabled' : '') + ' aria-label="다음 페이지">다음 ›</button>');
      btns.push('<span class="cat-page-info quiet small">' + page + ' / ' + totalPages + ' 페이지</span>');
      pagerEl.innerHTML = btns.join("");
    }

    function render() {
      if (!curList) return;
      var tokens = keywordTokens(activeKw);
      var hasKw = tokens.length > 0;
      var pool = currentPool();
      var rows = [];
      var matchedCount = 0;
      for (var i = 0; i < pool.length; i++) {
        var r = pool[i];
        var sc = hasKw ? scoreRec(r, tokens) : 0;
        if (hasKw && sc > 0) matchedCount++;
        rows.push({ r: r, sc: sc });
      }
      var useKw = hasKw && matchedCount > 0;
      if (useKw) rows = rows.filter(function (x) { return x.sc > 0; });
      sortRows(rows, useKw);
      var total = rows.length;
      lastTotal = total;
      var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
      if (curPage > totalPages) curPage = totalPages;
      if (curPage < 1) curPage = 1;
      var start = (curPage - 1) * PAGE_SIZE;
      var slice = rows.slice(start, start + PAGE_SIZE);

      var sd = findSido(activeSido);
      var sg = findSg(sd, activeSigungu);
      var where = [sd ? sd.n : "", sg ? sg.n : "", activeDong || ""].filter(Boolean).join(" ");
      var sumBits = [where || "전국"];
      if (activeKw) sumBits.push("‘" + activeKw + "’");
      sumBits.push(CAT_LABEL + " " + total.toLocaleString("ko-KR") + "곳");
      var mode = sortSel ? sortSel.value : "rank";
      sumBits.push(mode === "reviews" ? "리뷰 많은 순" : (mode === "rating" ? "평점 높은 순" : (mode === "name" ? "이름순" : "매칭·리뷰·평점 순")));
      if (summaryEl) summaryEl.textContent = sumBits.join(" · ");

      if (!slice.length) {
        listEl.innerHTML = '<p class="salon-empty">조건에 맞는 ' + escHtml(CAT_LABEL) + ' 매장이 없습니다. 지역이나 검색어를 바꿔 보세요.</p>';
      } else {
        listEl.innerHTML = slice.map(function (x, k) {
          var rank = start + k + 1;
          var hit = "";
          if (useKw) {
            var labels = matchLabels(x.r, tokens);
            if (labels.length) hit = activeKw + " 일치 · " + labels.slice(0, 3).join("·");
          }
          return rankCardHtml(x.r, rank, hit);
        }).join("");
      }
      renderPager(total, curPage, totalPages);

      if (countEl) countEl.textContent = total.toLocaleString("ko-KR") + "곳";
      if (hintEl) {
        hintEl.textContent = useKw
          ? "‘" + activeKw + "’ 일치 " + total.toLocaleString("ko-KR") + "곳"
          : (where ? where + " " + CAT_LABEL + " " + total.toLocaleString("ko-KR") + "곳" : "전체 " + total.toLocaleString("ko-KR") + "곳");
      }
      if (hasKw && matchedCount === 0) {
        setWarn("‘" + activeKw + "’와 일치하는 매장 정보가 없어 " + (where || "전국") + " " + CAT_LABEL + " 매장을 리뷰·평점 순으로 보여드립니다.");
      } else {
        setWarn("");
      }
    }

    function showIdle() {
      curKey = ""; curList = null; curPage = 1; lastTotal = 0;
      listEl.innerHTML = IDLE_HTML;
      if (pagerEl) pagerEl.innerHTML = "";
      if (summaryEl) summaryEl.textContent = "조건을 고르면 매장이 여기에 차례대로 표시됩니다.";
      if (countEl) countEl.textContent = "지역이나 시술을 선택해 주세요";
      if (hintEl) hintEl.textContent = "시/도를 고르면 해당 지역의 " + CAT_LABEL + " 매장을 불러옵니다";
      setWarn(""); setStatus("");
    }

    function trackSearch(sd, sg, dong, kw, n) {
      try {
        if (typeof window.gtag === "function") {
          window.gtag("event", "beauty_ranking_search", {
            sido: sd ? sd.n : "", sigungu: sg ? sg.n : "", dong: dong || "",
            category: cat, keyword: kw || "", result_count: n
          });
        }
      } catch (e) { /* noop */ }
    }

    function maybeTrack(source) {
      if (source === "init" && !activeKw) return;
      if (source === "sort") return;
      var sd = findSido(activeSido);
      var sg = findSg(sd, activeSigungu);
      trackSearch(sd, sg, activeDong, activeKw, lastTotal);
    }

    function runSearch(source) {
      var key = activeSido || "all";
      if (!activeSido && !activeKw && source === "init") { showIdle(); return; }
      activeKw = kwInput ? String(kwInput.value || "").trim() : activeKw;
      var seq = ++reqSeq;
      curPage = 1;
      if (curKey === key && curList) { render(); maybeTrack(source); return; }
      curKey = key; curList = null;
      var sd0 = findSido(activeSido);
      setStatus(key === "all" ? "전국 " + CAT_LABEL + " 매장 목록을 불러오는 중…" : (sd0 ? sd0.n : "") + " " + CAT_LABEL + " 매장 목록을 불러오는 중…");
      listEl.classList.add("is-loading");
      loadCards(key).then(function (arr) {
        if (seq !== reqSeq) return;
        curList = arr;
        listEl.classList.remove("is-loading");
        setStatus("");
        render();
        maybeTrack(source);
      }).catch(function () {
        if (seq !== reqSeq) return;
        curList = null; curKey = "";
        listEl.classList.remove("is-loading");
        setStatus("매장 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      });
    }

    function setSvcChip(label) {
      svcChips.forEach(function (c) {
        var on = (c.getAttribute("data-cat-svc") || "") === label;
        c.classList.toggle("is-active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    /* ----- 이벤트 ----- */
    if (goBtn) goBtn.addEventListener("click", function () { activeKw = kwInput ? kwInput.value.trim() : ""; runSearch("keyword"); });
    if (kwInput) {
      kwInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") { e.preventDefault(); activeKw = kwInput.value.trim(); runSearch("keyword"); }
      });
      kwInput.addEventListener("input", function () {
        if (!curList) { setSvcChip(""); return; }
        clearTimeout(searchTimer);
        searchTimer = setTimeout(function () {
          activeKw = kwInput.value.trim();
          setSvcChip(activeKw);
          curPage = 1;
          render();
        }, 220);
      });
      kwInput.addEventListener("search", function () { activeKw = kwInput.value.trim(); runSearch("keyword"); });
    }
    svcChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        var label = chip.getAttribute("data-cat-svc") || "";
        var isOn = chip.classList.contains("is-active");
        if (isOn) {
          setSvcChip("");
          if (kwInput) kwInput.value = "";
          activeKw = "";
        } else {
          setSvcChip(label);
          if (kwInput) kwInput.value = label;
          activeKw = label;
        }
        runSearch("chip");
      });
    });
    if (sortSel) sortSel.addEventListener("change", function () { curPage = 1; render(); });
    if (pagerEl) pagerEl.addEventListener("click", function (e) {
      var b = e.target && e.target.closest ? e.target.closest("[data-cat-page]") : null;
      if (!b || b.disabled) return;
      var n = parseInt(b.getAttribute("data-cat-page"), 10);
      if (!n || isNaN(n)) return;
      curPage = n;
      render();
      var res = document.getElementById("results");
      if (res && res.scrollIntoView) res.scrollIntoView({ behavior: "smooth", block: "start" });
    });

    /* ----- URL 파라미터: ?q= &sido= &sigungu= &dong= ----- */
    try {
      var params = new URLSearchParams(window.location.search);
      var q0 = params.get("q");
      if (q0 && kwInput) kwInput.value = q0;
      var sdParam = params.get("sido") || "";
      var sgParam = params.get("sigungu") || "";
      var dgParam = params.get("dong") || "";
      if (sdParam && cs.sido) {
        var sdObj = findSido(sdParam);
        if (sdObj) {
          cs.sido.value = sdParam; activeSido = sdParam;
          buildSg(sdParam);
          if (sgParam && cs.sg) {
            var sgObj = findSg(sdObj, sgParam);
            if (sgObj) {
              cs.sg.value = sgParam; activeSigungu = sgParam;
              buildDong(sdParam, sgParam);
              if (dgParam && cs.dong && (sgObj.d || []).indexOf(dgParam) !== -1) {
                cs.dong.value = dgParam; activeDong = dgParam;
              }
            }
          }
        }
      }
      activeKw = q0 ? String(q0).trim() : "";
      if (activeKw) setSvcChip(activeKw);
      if (activeSido || activeKw) runSearch("init");
      else showIdle();
    } catch (e) {
      showIdle();
    }
  }

  function initAll() {
    initRank10();
    Array.prototype.forEach.call(document.querySelectorAll("[data-cat-filter]"), initCategoryPage);
    Array.prototype.forEach.call(document.querySelectorAll("[data-filter-root]:not([data-home-filter])"), initRoot);
    Array.prototype.forEach.call(document.querySelectorAll("[data-home-filter]"), initHomeDirectory);
    initRankingTabs();
    initKrNavigator();
    initSlotCheck();
    initGuideFilter();
    initDetail();
  }

  function boot() {
    // TOP 10 검색기가 있는데 지역 트리가 인라인돼 있지 않으면(예: /guide/)
    // data/region-tree.json 을 불러와 초기화한다. (홈·/kr/는 __REGION_TREE 인라인)
    if (document.querySelector("[data-r10-root]") && !Array.isArray(window.__REGION_TREE)) {
      fetch(withRoot("data/region-tree.json"), { cache: "no-cache" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (t) { if (Array.isArray(t)) window.__REGION_TREE = t; })
        .catch(function () { /* noop */ })
        .then(initAll);
      return;
    }
    initAll();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
