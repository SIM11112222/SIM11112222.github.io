/* 인천 살롱 가이드 — 검색·필터·정렬 (의존성 없음) */
(function () {
  "use strict";

  function norm(s) {
    return String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
  }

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
    var countEl = root.querySelector("[data-count]");
    var moreBtn = listWrap ? listWrap.querySelector("[data-more]") : null;
    var initialLimit = parseInt((salonWrap && salonWrap.getAttribute("data-initial-limit")) || (listWrap && listWrap.getAttribute("data-initial-limit")) || "0", 10);
    var showAll = false;
    var activeArea = "";
    var activeCat = "";
    var activeChips = {};

    var items = Array.prototype.slice.call(salonWrap.querySelectorAll(".salon-item"));
    if (!items.length) return;

    // palce order for default sort
    items.forEach(function (el, i) {
      el.setAttribute("data-order", String(i));
    });

    function itemMatches(el, qTokens) {
      var tags = (el.getAttribute("data-tags") || "").split(" ");
      if (guSelect && guSelect.value) {
        if ((el.getAttribute("data-gu") || "") !== guSelect.value) return false;
      }
      if (regionSelect && regionSelect.value) {
        if ((el.getAttribute("data-region") || "") !== regionSelect.value) return false;
      }
      if (activeCat && (el.getAttribute("data-cat") || "") !== activeCat) return false;
      if (activeArea) {
        var meta = el.querySelector(".salon-meta");
        if (!meta || norm(meta.textContent).indexOf(norm(activeArea)) === -1) return false;
      }
      for (var i = 0; i < chips.length; i++) {
        var key = chips[i].getAttribute("data-chip");
        if (!activeChips[key]) continue;
        if (key === "clinic") {
          // [아윤채·클리닉] "clinic" 또는 "ayunche" 둘 다 포함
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

    function apply() {
      var q = search ? norm(search.value) : "";
      var qTokens = q ? q.split(" ").filter(Boolean) : [];
      var filtering = qTokens.length > 0 || !!activeArea || !!activeCat || !!Object.keys(activeChips).filter(function (k) { return activeChips[k]; }).length ||
        (guSelect && !!guSelect.value) || (regionSelect && !!regionSelect.value);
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

      // area groups visibility (gu pages)
      if (listWrap) {
        var groups = listWrap.querySelectorAll("[data-area-group]");
        Array.prototype.forEach.call(groups, function (g) {
          var visible = g.querySelectorAll(".salon-item:not(.is-hidden)").length;
          if (activeArea || activeCat || qTokens.length || Object.keys(activeChips).filter(function (k) { return activeChips[k]; }).length) {
            g.classList.toggle("is-hidden", visible === 0);
          } else {
            g.classList.remove("is-hidden");
          }
        });
      }

      if (countEl) {
        var total = items.length;
        var shownEl = salonWrap ? salonWrap.querySelectorAll(".salon-item:not(.is-hidden)").length : matched;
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
      var list = listWrap;
      // pick item parent (gu page: multiple lists) — sort each list separately for simplicity
      var containers = listWrap.querySelectorAll("[data-area-list]").length
        ? Array.prototype.slice.call(listWrap.querySelectorAll("[data-area-list]"))
        : (salonWrap !== listWrap ? [salonWrap] : [listWrap]);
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
          if (mode === "name") {
            return (a.getAttribute("data-name") || "").localeCompare(b.getAttribute("data-name") || "", "ko");
          }
          return parseInt(a.getAttribute("data-order") || "0", 10) - parseInt(b.getAttribute("data-order") || "0", 10);
        });
        its.forEach(function (el) { container.appendChild(el); });
      });
    }

    if (search) {
      search.addEventListener("input", apply);
    }
    if (guSelect) {
      guSelect.addEventListener("change", apply);
    }
    if (regionSelect) {
      regionSelect.addEventListener("change", apply);
    }
    catChips.forEach(function (chip) {
      chip.addEventListener("click", function () {
        activeCat = chip.getAttribute("data-cat-chip") || "";
        catChips.forEach(function (c) {
          var on = (c.getAttribute("data-cat-chip") || "") === activeCat;
          c.classList.toggle("is-active", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
        apply();
      });
    });
    if (sortSelect) {
      sortSelect.addEventListener("change", function () { sortItems(); apply(); });
    }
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
    if (moreBtn) {
      moreBtn.addEventListener("click", function () {
        showAll = true;
        apply();
      });
    }

    // URL ?q= 검색어 지원
    try {
      var params = new URLSearchParams(window.location.search);
      var q0 = params.get("q");
      if (q0 && search) {
        search.value = q0;
      }
      var cat0 = params.get("cat");
      if (cat0 && catChips.length) {
        var known = catChips.some(function (c) { return (c.getAttribute("data-cat-chip") || "") === cat0; });
        if (known) {
          activeCat = cat0;
          catChips.forEach(function (c) {
            var on = (c.getAttribute("data-cat-chip") || "") === activeCat;
            c.classList.toggle("is-active", on);
            c.setAttribute("aria-pressed", on ? "true" : "false");
          });
        }
      }
    } catch (e) { /* noop */ }
    sortItems();
    apply();
  }

  function boot() {
    var roots = document.querySelectorAll("[data-filter-root]");
    Array.prototype.forEach.call(roots, initRoot);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
