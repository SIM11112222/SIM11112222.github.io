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
    return Array.isArray(window.__REGION_TREE) ? window.__REGION_TREE : [];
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
    Array.prototype.forEach.call(document.querySelectorAll(".rank-item"), function (a) {
      a.addEventListener("click", function (ev) {
        var cat = a.getAttribute("data-rank-cat") || "";
        var kw = a.getAttribute("data-rank-kw") || "";
        var label = a.getAttribute("data-rank-label") || kw;
        if (cs.dong && activeDong) {
          ev.preventDefault();
          setCat(cat);
          if (search) search.value = kw;
          hideRankHint();
          sortItems();
          apply();
          scrollToDirectory();
        } else {
          ev.preventDefault();
          pendingRank = { cat: cat, kw: kw, label: label };
          showRankGuide(label);
        }
      });
    });

    sortItems();
    apply();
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
    var tree = Array.isArray(window.__SLOT_TREE) ? window.__SLOT_TREE : [];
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

  function lbItems() {
    return Array.prototype.slice.call(document.querySelectorAll("[data-lb-item]"));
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
    lbState.items = lbItems();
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
        ? '<span class="dm-photo"><img src="' + escHtml(d.image) + '" alt="' + escHtml(d.name) + ' 프로필 사진" referrerpolicy="no-referrer"></span>'
        : '<span class="dm-photo"><span class="designer-avatar-empty">' + escHtml((d.name || "?").slice(0, 1)) + "</span></span>";
      var photos = "";
      (d.photos || []).forEach(function (p) {
        photos += '<a class="dm-photo-item" href="' + escHtml(p.image) + '" data-lb-item data-lb-src="' + escHtml(p.image) + '" data-lb-cap="' + escHtml((p.name || d.name) + " · " + d.name) + '">' +
          '<img src="' + escHtml(p.image) + '" alt="' + escHtml(p.name || "") + '" loading="lazy" referrerpolicy="no-referrer"></a>';
      });
      var actions = "";
      if (d.booking) actions += '<a class="btn btn-primary" href="' + escHtml(d.booking) + '" target="_blank" rel="noopener nofollow">예약하기</a>';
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
  }

  function boot() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-filter-root]"), initRoot);
    initRankingTabs();
    initKrNavigator();
    initSlotCheck();
    initGuideFilter();
    initDetail();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
