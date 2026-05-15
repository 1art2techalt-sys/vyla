window.siteLoadStart = performance.now();


DOWNLOADS_ENABLED = !0,
    cache = new Map,
    MAX_CACHE_SIZE = 150;
let moviesData = null,
    tvShowsData = null,
    bannedData = null,
    aiBusy = !1,
    moviesDataPromise = null,
    tvShowsDataPromise = null,
    bannedDataPromise = null;

let navbarInlineSearchInput, hamburgerBtn, dropdownMenu, navbarBrandAndBack, mainNavbar, homePageHeroBanner, heroBannerBackground, heroBannerTitle, heroBannerOverview, heroBannerPlayBtn, heroBannerMoreInfoBtn, heroCarouselNav, heroTrailerToggleBtn, homeTabs, mainContentContainer, viewAllPage, viewAllTitle, viewAllGrid, viewAllBackBtn, historyGrid, clearHistoryBtn, favoritesGrid, watchLaterGrid, awardsSeasonGrid, communityFavoritesGrid, hboHighlightsGrid, actionMoviesGrid, personalizedRecommendationsGrid, historySection, favoritesSection, watchLaterSection, personalizedRecommendationsSection, toastContainer, trailerModal, trailerModalIframe, detailsOverlay, detailsOverlayPane, detailsOverlayBackdrop, detailsOverlayClose, detailsOverlayBackground, detailsOverlayBack, overlayTrailerToggleBtn, detailsOverlayTitleContainer, detailsOverlayOverview, overlayRatingBadge, overlayRating, overlayYear, overlayRuntime, overlayGenresContainer, overlayPlayBtn, overlayFavoriteBtn, overlayWatchLaterBtn, overlayDownloadBtn, overlayCastGrid, overlayEpisodesSection, overlaySeasonSelect, overlayEpisodesGrid, overlayTrailersSection, overlayTrailersGrid, overlayCastSection, overlayRelatedSection, trailerModalClose, footerSearchLink, castDetailsOverlay, overlayLanguage, overlaySourceButtons;

async function cachedFetch(url) {
    if (cache.has(url)) return cache.get(url);
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
        const data = await res.json();
        if (cache.size >= MAX_CACHE_SIZE) cache.delete(cache.keys().next().value);
        cache.set(url, data);
        return data;
    } catch (e) {
        return null;
    }
}

function getMoviesData() {
    if (!moviesDataPromise) moviesDataPromise = cachedFetch("entertainment/movies.json").then(d => moviesData = d);
    return moviesDataPromise
}

function getTvShowsData() {
    if (!tvShowsDataPromise) tvShowsDataPromise = cachedFetch("entertainment/tv-shows.json").then(d => tvShowsData = d);
    return tvShowsDataPromise
}

function getBannedData() {
    if (!bannedDataPromise) bannedDataPromise = cachedFetch("/blacklist/banned.json").then(d => bannedData = d);
    return bannedDataPromise
}

determineContentType = (item, sectionTitle = null) => {
    if (item.media_type) return item.media_type;
    if (item.first_air_date || item.seasons || item.episode_run_time || item.number_of_seasons || item.number_of_episodes) return "tv";
    if (item.release_date && !item.first_air_date) return "movie";
    if (sectionTitle) return sectionTitle === "Movies" ? "movie" : "tv";
    return item.name ? "tv" : "movie";
};

updateNavbarAvatar = () => {
    const navbarAvatar = document.getElementById("navbar-avatar") || document.querySelector("#navbar-avatar") || document.querySelector(".navbar-logo img");
    if (!navbarAvatar) return;
    if (window.auth?.currentUser) {
        navbarAvatar.src = window.auth.currentUser.avatar_url || "/images/icon.png";
        navbarAvatar.alt = `${window.auth.currentUser.username}'s Avatar`;
    } else {
        navbarAvatar.src = "/images/icon.png";
        navbarAvatar.alt = "Vyla Logo";
    }
};

setupNavSearch = () => {
    const navSearchContainer = document.getElementById("navSearchContainer"),
        navbarSearchToggle = document.getElementById("navbarSearchToggle") || document.querySelector(".search-toggle-button"),
        closeNavbarSearch = document.getElementById("closeNavbarSearch"),
        navbarInlineSearch = document.getElementById("navbarInlineSearch"),
        navbarAiToggleInput = document.getElementById("navbar-ai-mode-toggle"),
        mainNavbar = document.getElementById("mainNavbar");

    navbarInlineSearchInput = document.getElementById("navbarInlineSearchInput");

    if (navSearchContainer) navSearchContainer.style.cssText = "opacity:1;visibility:visible;pointer-events:auto";

    if (navbarSearchToggle && navbarInlineSearchInput) {
        navbarSearchToggle.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            mainNavbar?.classList.add("navbar-search-expanded");
            navbarInlineSearch?.classList.add("active");
            const lastSearch = sessionStorage.getItem("vyla_last_search");
            if (lastSearch) {
                navbarInlineSearchInput.value = lastSearch;
                handleInlineSearch(lastSearch);
            }
            setTimeout(() => navbarInlineSearchInput?.focus(), 100);
        });
    }

    if (navbarAiToggleInput) {
        navbarAiToggleInput.addEventListener("change", (e) => {
            const isActive = e.target.checked;
            navbarInlineSearchInput.placeholder = isActive ? "AI Mode Activated..." : "Search for movies or TV shows...";
            if (typeof window.showNotification === "function") {
                window.showNotification(isActive ? "AI mode activated" : "AI mode deactivated", isActive ? "success" : "info", 2000);
            }
        });
    }

    const clearAndGoHome = () => {
        mainNavbar?.classList.remove("navbar-search-expanded");
        navbarInlineSearch?.classList.remove("active");
        if (navbarInlineSearchInput) {
            navbarInlineSearchInput.value = "";
            navbarInlineSearchInput.placeholder = "Search for movies or TV shows...";
        }
        if (navbarAiToggleInput) navbarAiToggleInput.checked = false;
        sessionStorage.removeItem("vyla_last_search");
        handleInlineSearch("");
    };

    if (closeNavbarSearch) {
        closeNavbarSearch.addEventListener("click", (e) => {
            e.preventDefault();
            clearAndGoHome();
        });
    }

    document.addEventListener("click", (e) => {
        if (!navbarInlineSearch?.classList.contains("active")) return;
        const isHaptic = e.target.id === '__hx' || e.target.getAttribute('for') === '__hx';
        if (isHaptic) return;
        const isClickInside = navbarInlineSearch.contains(e.target) || navbarSearchToggle?.contains(e.target);
        const isAiToggle = e.target.closest(".toggle-switch") || e.target.id === "navbar-ai-mode-toggle";

        if (!isClickInside && !isAiToggle) {
            mainNavbar?.classList.remove("navbar-search-expanded");
            navbarInlineSearch?.classList.remove("active");
        }
    });

    let searchDebounceTimer;
    navbarInlineSearchInput?.addEventListener("input", () => {
        const query = navbarInlineSearchInput.value.trim();
        const isAi = navbarAiToggleInput?.checked;
        clearTimeout(searchDebounceTimer);
        searchDebounceTimer = setTimeout(() => {
            sessionStorage.setItem("vyla_last_search", query);
            if (!isAi) handleInlineSearch(query);
        }, 300);
    });

    navbarInlineSearchInput?.addEventListener("keydown", async (e) => {
        if (e.key === "Enter") {
            let query = navbarInlineSearchInput.value.trim();
            if (!query) return;
            const isAi = navbarAiToggleInput?.checked;
            if (isAi) {
                if (aiBusy) return;
                aiBusy = true;
                navbarInlineSearchInput.disabled = true;
                const originalPlaceholder = navbarInlineSearchInput.placeholder;
                navbarInlineSearchInput.placeholder = "AI is thinking...";
                if (typeof window.showNotification === "function") window.showNotification("AI is thinking...", "info", 999999);
                try {
                    const data = await fetch("https://vexa-ai.pages.dev/query", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            prompt: `Return exactly one movie or TV show title that best matches the user's request, output only the raw title with no quotes, no period, no extra text or explanation, no added punctuation unless it is part of the official title itself, do not include any year or numbers unrelated to the title, and choose the most relevant well-known match; user query:${query}`,
                            model: "vexa"
                        })
                    }).then(r => r.json());
                    if (data?.success && data?.response) {
                        query = data.response.replace(/\[model:.*\]/gi, "").trim();
                        navbarInlineSearchInput.value = query;
                        if (typeof window.showNotification === "function") {
                            const container = document.getElementById("notification-container");
                            if (container) container.innerHTML = "";
                            window.showNotification("AI found results", "success", 2000);
                        }
                    }
                } catch (err) {
                    if (typeof window.showNotification === "function") window.showNotification("AI search failed", "error", 3000);
                } finally {
                    aiBusy = false;
                    navbarInlineSearchInput.disabled = false;
                    navbarInlineSearchInput.placeholder = originalPlaceholder;
                    navbarInlineSearchInput.focus();
                    handleInlineSearch(query);
                }
            } else {
                handleInlineSearch(query);
            }
        }
    });
};

handleInlineSearch = async (query) => {
    const tabs = document.getElementById("home-tabs"),
        searchView = document.getElementById("inline-search-view"),
        searchGrid = document.getElementById("inline-search-grid"),
        hero = document.getElementById("homePageHeroBanner"),
        heroNav = document.getElementById("heroCarouselNav"),
        prevBtn = document.getElementById("heroPrevBtn"),
        nextBtn = document.getElementById("heroNextBtn"),
        footer = document.querySelector(".footer");

    const homeSections = [
        document.getElementById("history-section"),
        document.getElementById("favorites-section"),
        document.getElementById("watch-later-section"),
        document.getElementById("personalized-recommendations-section"),
        document.querySelector(".collections-section"),
        ...document.querySelectorAll(".tab-content")
    ];

    if (!query) {
        if (window.location.pathname !== "/") history.replaceState(null, "", "/");
        tabs?.classList.remove("hidden");
        hero?.classList.remove("hidden");
        if (heroNav) heroNav.style.display = "flex";
        if (prevBtn) prevBtn.style.display = "flex";
        if (nextBtn) nextBtn.style.display = "flex";
        searchView?.classList.add("hidden");
        if (footer) footer.style.display = "";
        homeSections.forEach(s => s?.classList.remove("hidden"));
        document.body.removeAttribute("data-page-context");
        if (homePageCarousel) {
            homePageCarousel.disabled = false;
            homePageCarousel.resume();
            homePageCarousel.renderSlide(homePageCarousel.currentIndex);
        }
        return;
    }

    const cleanQuery = query.replace(/\s+/g, "+");
    const newPath = `/search/${cleanQuery}`;
    if (window.location.pathname !== newPath) history.replaceState({ query }, "", newPath);

    tabs?.classList.add("hidden");
    if (heroNav) heroNav.style.display = "none";
    if (prevBtn) prevBtn.style.display = "none";
    if (nextBtn) nextBtn.style.display = "none";
    if (footer) footer.style.display = "none";
    homeSections.forEach(s => s?.classList.add("hidden"));

    searchView?.classList.remove("hidden");
    if (searchGrid) renderSkeletonGrid(searchGrid, 20);

    try {
        const data = await fetchFromTMDB("/search/multi", {
            query,
            page: 1,
            include_adult: false
        });

        if (data && data.results && searchGrid) {
            const results = data.results.filter(item => item.media_type !== "person" && (item.poster_path || item.backdrop_path));
            renderContentGrid(searchGrid, results, `No results found for "${query}"`);

            if (results.length > 0) {
                const topItem = results[0];
                const type = determineContentType(topItem);
                const heroConfig = getHeroConfigForPage("home");

                if (heroConfig) {
                    if (homePageCarousel) homePageCarousel.pause();
                    const fullHeroData = {
                        id: topItem.id,
                        type,
                        title: topItem.title || topItem.name,
                        overview: topItem.overview,
                        backdrop_path: topItem.backdrop_path || topItem.poster_path,
                        poster_path: topItem.poster_path,
                        logo_object: await getLogoPathForItem(type, topItem.id),
                        hero_trailer_key: await getTrailerKeyForItem(type, topItem.id)
                    };
                    updateHeroBannerDisplay(heroConfig, fullHeroData);
                }
            }
        }
    } catch (error) {
        if (searchGrid) searchGrid.innerHTML = '<div class="empty-state"><p>Error searching content.</p></div>';
    }
};

setupNavSearch();

metaViewport = document.querySelector("meta[name=viewport]");
if (metaViewport && /iPhone|iPad|iPod/.test(navigator.userAgent)) metaViewport.content = "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, shrink-to-fit=no";
let scrollTicking = !1;

handleScrollFade = () => {
    if (window.pageYOffset > window.innerHeight * .5) {
        document.body.classList.add("fade-in");
        window.removeEventListener("scroll", handleScrollFadeThrottled);
    }
};

handleScrollFadeThrottled = () => {
    if (!scrollTicking) {
        scrollTicking = !0;
        requestAnimationFrame(() => {
            handleScrollFade();
            scrollTicking = !1;
        });
    }
};

checkInitialScroll = () => {
    if (window.pageYOffset > window.innerHeight * .5) document.body.classList.add("fade-in");
    else window.addEventListener("scroll", handleScrollFadeThrottled, {
        passive: !0
    });
};

setupVideoControls = () => {
    const bgVideo = document.getElementById("bgVideo");
    if (!bgVideo || bgVideo._controlsInit) return;
    bgVideo._controlsInit = !0;
    const preventFullscreen = e => {
        e.preventDefault();
        e.stopPropagation();
        if (document.webkitFullscreenElement) document.webkitExitFullscreen();
        else if (document.fullscreenElement) document.exitFullscreen();
    };
    bgVideo.addEventListener("webkitfullscreenchange", preventFullscreen, {
        passive: !1
    });
    bgVideo.addEventListener("fullscreenchange", preventFullscreen, {
        passive: !1
    });
    bgVideo.addEventListener("enterpictureinpicture", e => {
        e.preventDefault();
        e.stopPropagation();
        if (document.pictureInPictureElement) document.exitPictureInPicture();
    }, {
        passive: !1
    });
    bgVideo.addEventListener("contextmenu", e => {
        e.preventDefault();
        e.stopPropagation();
        return !1;
    }, {
        passive: !1
    });
    bgVideo.controls = !1;
    bgVideo.removeAttribute("controls");
    let controlsInterval = setInterval(() => {
        const video = document.getElementById("bgVideo");
        if (!video) {
            clearInterval(controlsInterval);
            return;
        }
        video.controls = !1;
        video.removeAttribute("controls");
    }, 2000);
    const cleanup = () => {
        clearInterval(controlsInterval);
    };
    bgVideo.addEventListener("remove", cleanup, {
        once: !0
    });
    window._bgVideoCleanup = cleanup;
};
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
        checkInitialScroll();
        setupVideoControls();
    }, {
        once: !0,
        passive: !0
    });
} else {
    checkInitialScroll();
    setupVideoControls();
}
document.addEventListener("DOMContentLoaded", () => {
    checkInitialScroll();
    updateNavbarAvatar();
    setTimeout(updateNavbarAvatar, 1000);
});

setLangCookie = lang => {
    const domain = window.location.hostname;
    const opts = [`path=/;`, `path=/; domain=${domain}`, `path=/; domain=.${domain}`];
    opts.forEach(opt => document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; ${opt}`);
    if (lang !== "en") opts.forEach(opt => document.cookie = `googtrans=/auto/${lang}; ${opt}`);
};
(() => {
    const savedTheme = typeof localStorage !== "undefined" && localStorage ? localStorage.getItem("vyla_theme_cached") : null;
    const savedSettings = typeof localStorage !== "undefined" && localStorage ? localStorage.getItem("vyla_settings") : null;
    let customThemes = [],
        savedLanguage = "en";
    try {
        if (savedSettings) {
            const parsed = JSON.parse(savedSettings);
            if (parsed.custom_themes) customThemes = parsed.custom_themes;
            if (parsed.vyla_language) savedLanguage = parsed.vyla_language;
        } else {
            const directCustom = localStorage ? localStorage.getItem("custom_themes") : null;
            if (directCustom) customThemes = JSON.parse(directCustom);
            const localLang = localStorage ? localStorage.getItem("vyla_language") : null;
            if (localLang) savedLanguage = localLang;
        }
    } catch (e) { }
    window.auth = window.auth || {};
    window.auth.getSetting = window.auth.getSetting || ((key, def) => {
        if (key === "custom_themes") return customThemes;
        if (key === "vyla_language") return savedLanguage;
        return def;
    });
    if (savedTheme && savedTheme !== "default") applyTheme(savedTheme);
    else document.documentElement.removeAttribute("data-theme");
    setLangCookie(savedLanguage);
    const style = document.createElement("style");
    style.textContent = "body.view-all-mode::before { display: none !important; }";
    document.head.appendChild(style);
})();

navbar = document.querySelector(".navbar"),
    menu = document.querySelector(".fullscreen-menu");

function updateNavbarState() {
    if (!menu || !navbar) return;
    navbar.classList.toggle("no-blur", menu.classList.contains("open"));
}
let scrollTimeout, isScrolling = !1;
window.addEventListener("scroll", () => {
    if (navbar) navbar.classList.toggle("scrolled", window.scrollY >= 100);
    const maintBanner = document.getElementById("maintenance-banner"),
        bannerWrapper = document.getElementById("maintenance-banner-wrapper");
    if (maintBanner && maintBanner.style.display !== "none" && !document.body.classList.contains("overlay-open")) {
        if (window.scrollY >= 50) {
            maintBanner.classList.add("scrolled");
            maintBanner.classList.remove("expanded");
            if (bannerWrapper) bannerWrapper.classList.add("scrolled");
            isScrolling = !0;
        } else if (window.scrollY === 0) {
            maintBanner.classList.remove("scrolled");
            if (bannerWrapper) bannerWrapper.classList.remove("scrolled");
            isScrolling = !1;
            clearTimeout(scrollTimeout);
        }
    }
}, {
    passive: !0
});
if (menu) new MutationObserver(updateNavbarState).observe(menu, {
    attributes: !0,
    attributeFilter: ["class"]
});

layoutCache = new Map,
    LAYOUT_CACHE_MAX = 10;
let layoutTicking = !1;

function applyMaintenanceLayout() {
    if (layoutTicking) return;
    layoutTicking = !0;
    requestAnimationFrame(() => {
        const maintBanner = document.getElementById("maintenance-banner"),
            incognitoBanner = document.getElementById("incognito-banner"),
            dropdown = document.querySelector(".dropdown-menu"),
            navbar = document.querySelector(".navbar"),
            minimalherocontent = document.querySelector(".minimal-hero-content"),
            viewAllHeaders = document.querySelectorAll(".view-all-header");
        let totalTop = 0;
        if (incognitoBanner && window.getComputedStyle(incognitoBanner).display !== "none") {
            const height = layoutCache.get("incognito") || incognitoBanner.offsetHeight || 38;
            if (layoutCache.size >= LAYOUT_CACHE_MAX) layoutCache.clear();
            layoutCache.set("incognito", height);
            incognitoBanner.style.top = "0px";
            totalTop += height;
        }
        if (maintBanner && window.getComputedStyle(maintBanner).display !== "none") {
            const height = layoutCache.get("maint") || maintBanner.offsetHeight || 48;
            if (layoutCache.size >= LAYOUT_CACHE_MAX) layoutCache.clear();
            layoutCache.set("maint", height);
            maintBanner.style.top = `${totalTop}px`;
            totalTop += height;
        }
        const safeAreaTopValue = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("safe-area-inset-top") || "0px");
        if (navbar) navbar.style.top = `${totalTop}px`;
        if (dropdown) dropdown.style.top = `calc(48px + var(--spacing-sm) + 8px + ${totalTop + safeAreaTopValue}px)`;
        if (viewAllHeaders.length) viewAllHeaders.forEach(h => h.style.paddingTop = "0");
        if (minimalherocontent) minimalherocontent.style.paddingTop = "0";
        layoutTicking = !1;
    });
}
(() => {
    const heroBanner = document.getElementById("heroBannerBackground");
    if (!heroBanner) return;
    const firstImg = heroBanner.querySelector("img");
    if (!firstImg) return;
    const fadeOutOverlay = () => {
        const style = document.createElement("style");
        style.id = "hero-overlay-fade";
        style.textContent = `body:not(.minimal-mode-active) .hero-banner-background.overlay-loaded::before { opacity: 0 !important; transition: opacity 0.5s ease-in-out; } body:not(.minimal-mode-active) .hero-banner-background.overlay-hidden::before { display: none !important; }`;
        if (!document.getElementById("hero-overlay-fade")) document.head.appendChild(style);
        heroBanner.classList.add("overlay-loaded");
        setTimeout(() => heroBanner.classList.add("overlay-hidden"), 500);
    };
    if (firstImg.complete && firstImg.naturalHeight !== 0) fadeOutOverlay();
    else firstImg.addEventListener("load", fadeOutOverlay, {
        once: !0,
        passive: !0
    });
})();
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", applyMaintenanceLayout, {
    once: !0,
    passive: !0
});
else applyMaintenanceLayout();

function updateIncognitoBanner(active) {
    let banner = document.getElementById("incognito-banner");
    if (active) {
        if (!banner) {
            banner = document.createElement("div");
            banner.id = "incognito-banner";
            banner.style.cssText = "display: flex; align-items: center; justify-content: center; width: 100%; padding: 10px; background-color: #323639; color: #e8eaed; font-size: 14px; font-weight: 500; z-index: 10002; box-shadow: 0 2px 5px rgba(0,0,0,0.2); position: fixed; top: 10px; left: 0; transition: top 0.3s ease;";
            banner.innerHTML = '<i class="fas fa-user-secret" style="margin-right: 8px; font-size: 1.1em;"></i> You are in Incognito Mode';
            document.body.prepend(banner);
        }
        banner.style.display = "flex";
    } else if (banner) banner.style.display = "none";
    requestAnimationFrame(applyMaintenanceLayout);
}

function updateMaintenanceBanner(active, message, type = "warning", mediaType = null, mediaUrl = null) {
    let banner = document.getElementById("maintenance-banner"),
        bannerWrapper = document.getElementById("maintenance-banner-wrapper");
    if (active) {
        const theme = {
            info: {
                bgColor: "#4a5568"
            },
            warning: {
                bgColor: "#f0ad4e"
            },
            error: {
                bgColor: "#e53e3e"
            }
        }[type] || {
            bgColor: "#f0ad4e"
        };
        if (!banner) {
            if (!bannerWrapper) {
                bannerWrapper = document.createElement("div");
                bannerWrapper.id = "maintenance-banner-wrapper";
                document.body.prepend(bannerWrapper);
            }
            banner = document.createElement("div");
            banner.id = "maintenance-banner";
            bannerWrapper.appendChild(banner);
        } else {
            if (!bannerWrapper) {
                bannerWrapper = document.createElement("div");
                bannerWrapper.id = "maintenance-banner-wrapper";
                document.body.prepend(bannerWrapper);
                bannerWrapper.appendChild(banner);
            }
            banner.style.cssText = "position:relative;top:0;left:0;width:100%;align-items:center;justify-content:center;padding:12px;font-size:16px;color:#fff;text-align:center;";
        }
        banner.style.backgroundColor = mediaType && mediaUrl ? "transparent" : theme.bgColor;
        banner.style.borderBottom = !mediaType || !mediaUrl ? `1px solid ${theme.bgColor}` : "none";
        banner.innerHTML = `${message || "The site is currently undergoing maintenance."}<div class="maintenance-banner-handle"></div>`;
        const prevMedia = banner.querySelector(".banner-media");
        if (prevMedia) prevMedia.remove();
        if (mediaType && mediaUrl) {
            const mediaEl = document.createElement(mediaType === "video" ? "video" : "img");
            mediaEl.className = "banner-media";
            mediaEl.src = mediaUrl;
            mediaEl.style.cssText = "position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;z-index:-1;border-radius:inherit;";
            if (mediaType === "video") {
                mediaEl.autoplay = !0;
                mediaEl.loop = !0;
                mediaEl.muted = !0;
                mediaEl.playsInline = !0;
                mediaEl.setAttribute("playsinline", "");
                mediaEl.setAttribute("preload", "auto");
                mediaEl.addEventListener("error", () => {
                    mediaEl.pause();
                    mediaEl.autoplay = !1;
                });
                mediaEl.addEventListener("stalled", () => setTimeout(() => {
                    if (mediaEl.paused && document.visibilityState === "visible") mediaEl.play().catch(() => { });
                }, 1000));
            }
            banner.appendChild(mediaEl);
        }
        const handleBannerInteraction = () => {
            banner.classList.add("expanded");
            banner.classList.remove("scrolled");
            if (bannerWrapper) bannerWrapper.classList.remove("scrolled");
        };
        const handle = banner.querySelector(".maintenance-banner-handle");
        if (handle) {
            let isDragging = !1,
                startY = 0,
                currentY = 0;
            const handleDragStart = e => {
                if (isMobileDevice()) {
                    isDragging = !0;
                    startY = e.touches ? e.touches[0].clientY : e.clientY;
                    handle.style.cursor = "grabbing";
                    document.body.style.overflow = "hidden";
                    e.preventDefault();
                }
            };
            const handleDragMove = e => {
                if (!isDragging) return;
                currentY = e.touches ? e.touches[0].clientY : e.clientY;
                const deltaY = currentY - startY;
                if (deltaY > 20) {
                    handleBannerInteraction();
                    isDragging = !1;
                    handle.style.cursor = "grab";
                    document.body.style.overflow = "";
                } else if (deltaY < -20 && banner.classList.contains("expanded")) {
                    banner.classList.remove("expanded");
                    if (window.scrollY >= 50) {
                        banner.classList.add("scrolled");
                        if (bannerWrapper) bannerWrapper.classList.add("scrolled");
                    }
                    isDragging = !1;
                    handle.style.cursor = "grab";
                    document.body.style.overflow = "";
                }
            };
            const handleDragEnd = () => {
                isDragging = !1;
                handle.style.cursor = "grab";
                document.body.style.overflow = "";
            };
            handle.removeEventListener("touchstart", handleDragStart);
            handle.removeEventListener("touchmove", handleDragMove);
            handle.removeEventListener("touchend", handleDragEnd);
            handle.removeEventListener("mousedown", handleDragStart);
            handle.addEventListener("touchstart", handleDragStart, {
                passive: !1
            });
            handle.addEventListener("touchmove", handleDragMove, {
                passive: !1
            });
            handle.addEventListener("touchend", handleDragEnd);
            if (!isMobileDevice()) {
                handle.addEventListener("mousedown", handleDragStart);
                document.addEventListener("mousemove", handleDragMove);
                document.addEventListener("mouseup", handleDragEnd);
            }
        }
        banner.removeEventListener("click", handleBannerInteraction);
        banner.removeEventListener("touchstart", handleBannerInteraction);
        banner.addEventListener("click", handleBannerInteraction);
        banner.addEventListener("touchstart", handleBannerInteraction, {
            passive: !0
        });
    } else {
        if (banner) {
            banner.style.display = "none";
            const prevMedia = banner.querySelector(".banner-media");
            if (prevMedia) prevMedia.remove();
        }
        if (bannerWrapper) bannerWrapper.style.display = "none";
    }
    requestAnimationFrame(applyMaintenanceLayout);
}

isMobileDevice = () => ('ontouchstart' in window || navigator.maxTouchPoints > 0) && (window.innerWidth <= 909 || window.innerHeight <= 909);

isChromebook = () => /CrOS/.test(navigator.userAgent) || (/Linux/.test(navigator.platform) && navigator.userAgent.includes("Android")) || (window.innerWidth >= 1200 && window.innerWidth <= 1400 && window.innerHeight >= 600 && window.innerHeight <= 800);

function enableMobileSwipeToClose(pane, closeCallback, options = {}) {
    if (!pane || !isMobileDevice()) return;
    const {
        scrollContainerSelector = ".details-overlay-scroll-container", dragHandleSelector = ".drag-handle", threshold = 70, velocityThreshold = 0.15, disableExpand = !1
    } = options;
    let isDragging = !1,
        startY = 0,
        currentY = 0,
        startTime = 0,
        isExpanded = !1,
        startTop = 0;
    const EXPAND_THRESHOLD = 15,
        COLLAPSE_THRESHOLD = 15,
        originalMaxHeight = pane.style.maxHeight || "75vh",
        originalTransform = pane.style.transform || "scale(1)",
        originalBorderRadius = pane.style.borderRadius || "var(--border-radius-round)",
        originalBoxShadow = pane.style.boxShadow || "0 25px 50px -12px rgba(0, 0, 0, 0.5)";
    const handleTouchMove = e => {
        if (!isDragging) return;
        const touchY = e.touches[0].clientY,
            delta = touchY - startY;
        if (isExpanded) {
            if (delta > 10 && e.cancelable) e.preventDefault();
            currentY = touchY;
            const newTop = Math.max(0, startTop + delta);
            requestAnimationFrame(() => {
                const dragProgress = Math.min(1, newTop / 300),
                    scaleValue = 1 - dragProgress * .04;
                pane.style.transform = `translate3d(0, ${newTop}px, 0) scale(${scaleValue})`;
                const currentHeight = 99 - dragProgress * 14,
                    currentRadius = 24 - dragProgress * 12;
                pane.style.height = `${currentHeight}vh`;
                pane.style.borderRadius = `${currentRadius}px ${currentRadius}px 0 0`;
                const overlay = pane.closest(".details-overlay");
                if (overlay) {
                    const backdrop = overlay.querySelector(".details-overlay-backdrop");
                    if (backdrop) backdrop.style.backgroundColor = `rgba(0, 0, 0, ${.85 - dragProgress * .35})`;
                }
            });
        } else {
            if (delta < -10 && !disableExpand) {
                if (e.cancelable) e.preventDefault();
                currentY = touchY;
                const stretchProgress = Math.min(1, Math.abs(delta) / 400),
                    easeOut = 1 - Math.pow(1 - stretchProgress, 3),
                    translateY = delta * (.6 * (1 - easeOut * .15));
                requestAnimationFrame(() => pane.style.transform = `translate3d(0, ${translateY}px, 0) scale(${1.0 + easeOut * .02})`);
            } else if (delta > 0) {
                if (e.cancelable) e.preventDefault();
                currentY = touchY;
                const stretchProgress = Math.min(1, Math.abs(delta) / 300),
                    easeOut = 1 - Math.pow(1 - stretchProgress, 3),
                    translateY = delta * (.8 * (1 - easeOut * .2));
                requestAnimationFrame(() => pane.style.transform = `translate3d(0, ${translateY}px, 0) scale(${1.0 - easeOut * .04})`);
            }
        }
    };
    const handleTouchEnd = () => {
        if (!isDragging) return;
        isDragging = !1;
        document.removeEventListener("touchmove", handleTouchMove);
        document.removeEventListener("touchend", handleTouchEnd);
        const delta = currentY - startY,
            time = Date.now() - startTime,
            velocity = Math.abs(delta / time);
        if (isExpanded) {
            if (delta > COLLAPSE_THRESHOLD || (velocity > .1 && delta > 30)) collapseToNormal();
            else if (!isChromebook()) snapToExpanded();
        } else {
            if (delta > threshold || (velocity > velocityThreshold && delta > 20)) {
                requestAnimationFrame(() => {
                    const overlay = pane.closest(".details-overlay");
                    if (overlay) overlay.style.opacity = "0";
                    pane.style.transition = "transform 0.4s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.3s ease-out";
                    pane.style.transform = "translate3d(0, 100%, 0) scale(0.95)";
                    setTimeout(() => {
                        pane.style.cssText = `transition:;transform:${originalTransform};border-radius:${originalBorderRadius};box-shadow:${originalBoxShadow};max-height:${originalMaxHeight};display:none;`;
                        isExpanded = !1;
                        delete pane.dataset.expanded;
                        if (overlay) {
                            overlay.style.opacity = "";
                            overlay.classList.remove("active");
                            const backdrop = overlay.querySelector(".details-overlay-backdrop");
                            if (backdrop) backdrop.style.backgroundColor = "";
                        }
                        if (typeof closeCallback === "function") closeCallback();
                    }, 400);
                });
            } else if (!disableExpand && (delta < -EXPAND_THRESHOLD || (velocity > velocityThreshold && delta < -50))) expandToFull();
            else resetToNormal();
        }
    };
    const expandToFull = () => {
        isExpanded = !0;
        pane.style.transition = "transform 0.6s cubic-bezier(0.19, 1, 0.22, 1), height 0.6s cubic-bezier(0.19, 1, 0.22, 1), border-radius 0.6s cubic-bezier(0.19, 1, 0.22, 1)";
        pane.style.transform = "translate3d(0, 0, 0) scale(1)";
        pane.style.height = "85vh";
        pane.style.maxHeight = "85vh";
        requestAnimationFrame(() => {
            pane.dataset.expanded = "true";
            const overlay = pane.closest(".details-overlay");
            if (overlay) {
                const backdrop = overlay.querySelector(".details-overlay-backdrop");
                if (backdrop) {
                    backdrop.style.transition = "background-color 0.6s cubic-bezier(0.19, 1, 0.22, 1)";
                    backdrop.style.backgroundColor = "rgba(var(--glass-base-bg-darker), 0.95)";
                }
            }
            const scrollContainer = pane.querySelector(".details-overlay-scroll-container");
            if (scrollContainer) scrollContainer.style.touchAction = "pan-y";
            pane.style.touchAction = "none";
        });
        setTimeout(() => pane.style.transition = "", 600);
    };
    const collapseToNormal = () => {
        isExpanded = !1;
        delete pane.dataset.expanded;
        const currentTransformMatch = pane.style.transform.match(/translate3d\(0,\s*([-\d.]+)px,\s*0\)\s*scale\(([\d.]+)\)/),
            currentOffset = currentTransformMatch ? parseFloat(currentTransformMatch[1]) : 0,
            currentScale = currentTransformMatch ? parseFloat(currentTransformMatch[2]) : 1;
        pane.style.transition = "transform 0.5s cubic-bezier(0.19, 1, 0.22, 1), height 0.5s cubic-bezier(0.19, 1, 0.22, 1), border-radius 0.5s cubic-bezier(0.19, 1, 0.22, 1)";
        requestAnimationFrame(() => {
            pane.style.transform = `translate3d(0, ${currentOffset}px, 0) scale(${currentScale})`;
            setTimeout(() => {
                pane.style.transform = "translate3d(0, 0, 0) scale(1)";
                pane.style.height = "";
                pane.style.maxHeight = originalMaxHeight;
                pane.style.borderRadius = originalBorderRadius;
                pane.style.boxShadow = originalBoxShadow;
            }, 50);
        });
        const overlay = pane.closest(".details-overlay");
        if (overlay) {
            const backdrop = overlay.querySelector(".details-overlay-backdrop");
            if (backdrop) {
                backdrop.style.transition = "background-color 0.5s cubic-bezier(0.19, 1, 0.22, 1)";
                backdrop.style.backgroundColor = "";
            }
        }
    };
    const snapToExpanded = () => {
        pane.style.transition = "transform 0.5s cubic-bezier(0.19, 1, 0.22, 1), height 0.5s cubic-bezier(0.19, 1, 0.22, 1)";
        pane.style.transform = "translate3d(0, 0, 0) scale(1)";
        pane.style.height = "93vh";
        pane.style.borderRadius = "24px 24px 0 0";
        pane.style.maxWidth = "100vw";
        pane.style.width = "100vw";
        const overlay = pane.closest(".details-overlay");
        if (overlay) {
            const backdrop = overlay.querySelector(".details-overlay-backdrop");
            if (backdrop) {
                backdrop.style.transition = "background-color 0.5s cubic-bezier(0.19, 1, 0.22, 1)";
                backdrop.style.backgroundColor = "rgba(0, 0, 0, 0.85)";
            }
        }
        setTimeout(() => pane.style.transition = "", 500);
    };
    const resetToNormal = () => {
        pane.style.transition = "all 0.5s cubic-bezier(0.19, 1, 0.22, 1)";
        pane.style.transform = originalTransform;
        pane.style.borderRadius = originalBorderRadius;
        pane.style.height = "";
        pane.style.maxHeight = originalMaxHeight;
        isExpanded = !1;
        delete pane.dataset.expanded;
        setTimeout(() => pane.style.transition = "", 500);
    };
    const handleTouchStart = e => {
        if (e.touches.length > 1) return;
        const target = e.target;
        if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.closest(".setting-range-wrapper") || target.closest("button") || target.closest(".settings-back-btn") || target.tagName === "BUTTON") return;
        const currentlyExpanded = pane.dataset.expanded === "true" || isExpanded;
        if (currentlyExpanded) {
            const rect = pane.getBoundingClientRect(),
                touchY = e.touches[0].clientY,
                relativeY = touchY - rect.top,
                dragger = pane.querySelector(dragHandleSelector),
                isDragger = dragger && (dragger.contains(target) || target === dragger),
                header = pane.querySelector(".help-header, .settings-navigation-header"),
                isHeader = header && (header.contains(target) || target === header) || isDragger;
            if (relativeY < 100 || isDragger || isHeader) {
                isDragging = !0;
                startY = touchY;
                currentY = startY;
                startTime = Date.now();
                isExpanded = !0;
                const match = pane.style.transform.match(/translate3d\(0,\s*([-\d.]+)px/);
                startTop = match ? parseFloat(match[1]) : 0;
                pane.style.transition = "none";
                if (e.cancelable) e.preventDefault();
                document.addEventListener("touchmove", handleTouchMove, {
                    passive: !1
                });
                document.addEventListener("touchend", handleTouchEnd);
            }
            return;
        }
        if (isMobileDevice()) {
            pane.style.maxWidth = "100vw";
            pane.style.width = "100vw";
        }
        const rect = pane.getBoundingClientRect(),
            touchY = e.touches[0].clientY,
            relativeY = touchY - rect.top,
            dragger = pane.querySelector(dragHandleSelector),
            isDragger = dragger && (dragger.contains(target) || target === dragger),
            header = pane.querySelector(".help-header, .settings-navigation-header"),
            isHeader = header && (header.contains(target) || target === header) || isDragger;
        if (isHeader || isDragger || relativeY < 100) {
            isDragging = !0;
            startY = touchY;
            currentY = startY;
            startTime = Date.now();
            pane.style.transition = "none";
            document.addEventListener("touchmove", handleTouchMove, {
                passive: !1
            });
            document.addEventListener("touchend", handleTouchEnd);
        }
    };
    const restoreExpandedState = () => {
        if (!pane.closest(".details-overlay")?.classList.contains("active")) return;
        if (pane.dataset.expanded === "true" && !isChromebook()) {
            isExpanded = !0;
            expandToFull();
        }
    };
    restoreExpandedState();
    if (pane._vylaSwipeHandler) pane.removeEventListener("touchstart", pane._vylaSwipeHandler);
    pane._vylaSwipeHandler = handleTouchStart;
    pane.addEventListener("touchstart", handleTouchStart, {
        passive: !1
    });
    const handleHeaderClick = e => {
        const dragger = pane.querySelector(dragHandleSelector),
            header = pane.querySelector(".help-header, .settings-navigation-header"),
            isDragger = dragger && (dragger.contains(e.target) || e.target === dragger),
            isHeader = header && (header.contains(e.target) || e.target === header) || isDragger,
            rect = pane.getBoundingClientRect(),
            relativeY = e.clientY - rect.top,
            isTopArea = relativeY < 100;
        if (isHeader || isDragger || isTopArea) {
            const currentlyExpanded = pane.dataset.expanded === "true" || isExpanded;
            if (currentlyExpanded) collapseToNormal();
            else expandToFull();
        }
    };
    if (pane._vylaHeaderClickHandler) pane.removeEventListener("click", pane._vylaHeaderClickHandler);
    pane._vylaHeaderClickHandler = handleHeaderClick;
    pane.addEventListener("click", handleHeaderClick);
    const scrollContainer = pane.querySelector(scrollContainerSelector);
    if (scrollContainer) {
        let lastScrollTop = 0;
        const handleScroll = () => {
            const currentlyExpanded = pane.dataset.expanded === "true" || isExpanded;
            if (currentlyExpanded) {
                const currentScrollTop = scrollContainer.scrollTop,
                    scrollDelta = currentScrollTop - lastScrollTop;
                if (scrollDelta > 30 && currentScrollTop > 50) collapseToNormal();
                lastScrollTop = currentScrollTop;
            }
        };
        if (scrollContainer._vylaScrollHandler) scrollContainer.removeEventListener("scroll", scrollContainer._vylaScrollHandler);
        scrollContainer._vylaScrollHandler = handleScroll;
        scrollContainer.addEventListener("scroll", handleScroll, {
            passive: !0
        });
    }
    const handleResize = () => {
        if (isMobileDevice() || ((isExpanded || pane.dataset.expanded === "true") && !isChromebook())) {
            pane.style.maxWidth = "100vw";
            pane.style.width = "100vw";
        } else {
            pane.style.maxWidth = "55vw";
            pane.style.width = "100%";
        }
    };
    window.addEventListener("resize", handleResize);
    pane._resizeHandler = handleResize;
    const settingsOverlay = pane.closest("#settings-overlay");
    if (settingsOverlay) {
        const observer = new MutationObserver(mutations => {
            mutations.forEach(mutation => {
                if (mutation.type === "attributes" && mutation.attributeName === "class") {
                    const view = mutation.target;
                    if (view.classList.contains("settings-view") && view.classList.contains("active")) setTimeout(restoreExpandedState, 50);
                }
            });
        });
        settingsOverlay.querySelectorAll(".settings-view").forEach(view => observer.observe(view, {
            attributes: !0
        }));
        pane._settingsObserver = observer;
    }
    pane._cleanupSwipeHandler = () => {
        window.removeEventListener("resize", handleResize);
        if (pane._settingsObserver) pane._settingsObserver.disconnect();
        if (pane._vylaHeaderClickHandler) pane.removeEventListener("click", pane._vylaHeaderClickHandler);
        const scrollContainer = pane.querySelector(scrollContainerSelector);
        if (scrollContainer && scrollContainer._vylaScrollHandler) scrollContainer.removeEventListener("scroll", scrollContainer._vylaScrollHandler);
        isExpanded = !1;
        delete pane.dataset.expanded;
    };
}
if ("ontouchstart" in window) {
    document.addEventListener("touchstart", e => {
        const overlay = e.target.closest(".details-overlay, .custom-confirm-overlay, .login-modal-overlay");
        if (overlay && overlay.classList.contains("active")) e.stopPropagation();
    }, {
        passive: !0
    });
    document.addEventListener("gesturestart", e => e.preventDefault());
    document.documentElement.style.touchAction = "manipulation";
    document.documentElement.style.webkitTapHighlightColor = "transparent";
}
window.updateMaintenanceBanner = updateMaintenanceBanner;

PLAYER_SOURCES_CONFIG = [{
    id: "vylaapi",
    name: "Vyla API",
    isFrench: !1,
    urls: {
        movie: "https://vyla-player.pages.dev/?id={id}",
        tv: "https://vyla-player.pages.dev/?id={id}&season={season}&episode={episode}"
    }
}];
async function fetchFromTMDB(endpoint, queryParams = {}, options = {}) {
    const paramsStr = new URLSearchParams(queryParams).toString(),
        cacheKey = `tmdb_${endpoint}${paramsStr ? "?" + paramsStr : ""}`;
    if (cache.has(cacheKey)) return cache.get(cacheKey);
    const maxRetries = 3,
        retryDelay = 1000;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const url = new URL(`https://api.themoviedb.org/3${endpoint}`);
            url.searchParams.append("api_key", "338a47b75eab45d9e64e67088f910f93");
            for (const key in queryParams)
                if (queryParams[key]) url.searchParams.append(key, queryParams[key]);
            const response = await fetchWithTimeout(url.toString(), options, 15000);
            if (!response.ok) throw new Error(`TMDB fetch failed: ${response.status}`);
            const data = await response.json();
            if (cache.size >= MAX_CACHE_SIZE) cache.delete(cache.keys().next().value);
            cache.set(cacheKey, data);
            return data;
        } catch (error) {
            if (attempt === maxRetries) throw new Error(`Failed to fetch from TMDB after ${maxRetries} attempts: ${error.message}`);
            await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
        }
    }
}

function setupOverlayScrollFade(overlayElement) {
    if (!overlayElement) return;
    const pane = overlayElement.querySelector(".details-overlay-pane"),
        overlays = document.querySelectorAll("#details-overlay .details-overlay-pane, #settings-overlay .details-overlay-pane, #feedback-survey-overlay .details-overlay-pane, #help-overlay .details-overlay-pane");
    overlays.forEach(overlay => overlay.style.setProperty("--random-bg", "var(--primary-accent)"));
    if (pane) {
        pane.style.setProperty("--header-bg-opacity", 1);
        pane.style.setProperty("--random-bg-opacity", 1);
    }
    const titleElement = overlayElement.querySelector(".overlay-title"),
        scrollContainer = overlayElement.querySelector(".details-overlay-scroll-container"),
        overlayId = overlayElement.id;
    if (scrollContainer) {
        let scrollRAF;
        const handleScroll = () => {
            const scrollTop = scrollContainer.scrollTop,
                maxScroll = 300,
                opacity = Math.max(0, 1 - scrollTop / maxScroll),
                backgroundElement = overlayElement.querySelector(".details-overlay-background");
            if (backgroundElement) backgroundElement.style.opacity = 1;
            else if (pane) pane.style.setProperty("--random-bg-opacity", opacity);
            if (titleElement && (overlayId === "help-overlay" || overlayId === "feedback-survey-overlay" || overlayId === "cast-details-overlay" || overlayId === "settings-overlay")) {
                let isTitleVisible = titleElement.classList.contains("visible");
                const shouldShowSticky = scrollTop > 50;
                if (shouldShowSticky && !isTitleVisible) titleElement.classList.add("sticky", "visible");
                else if (!shouldShowSticky && isTitleVisible) titleElement.classList.remove("sticky", "visible");
            }
        };
        scrollContainer.addEventListener("scroll", () => {
            if (scrollRAF) cancelAnimationFrame(scrollRAF);
            scrollRAF = requestAnimationFrame(handleScroll);
        }, {
            passive: !0
        });
        handleScroll();
    }
}
let scrollY = 0;

function lockScroll() {
    if (document.body.classList.contains("scroll-locked")) return;
    scrollY = window.scrollY;
    document.body.classList.add("scroll-locked");
    document.body.style.setProperty("--scroll-position", `-${scrollY}px`, "important");
    document.body.style.position = "fixed";
    document.body.style.top = `-${scrollY}px`;
    document.body.style.width = "100%";
    document.body.style.overflowY = "hidden";
}

function unlockScroll() {
    if (!document.body.classList.contains("scroll-locked")) return;
    const scrollPos = scrollY;
    document.body.classList.remove("scroll-locked");
    document.body.style.removeProperty("--scroll-position");
    document.body.style.top = "";
    document.body.style.position = "";
    document.body.style.width = "";
    document.body.style.overflowY = "";
    window.scrollTo(0, scrollPos);
    if (typeof applyMaintenanceLayout === "function") requestAnimationFrame(applyMaintenanceLayout);
}
class OverlayManager {
    constructor(config) {
        this.overlayId = config.overlayId;
        this.triggerBtnId = config.triggerBtnId;
        this.onOpen = config.onOpen || (() => { });
        this.onClose = config.onClose || (() => { });
        this.customInit = config.customInit || (() => { });
        this.enableMobileSwipe = config.enableMobileSwipe !== !1;
        this.overlay = null;
        this.triggerBtn = null;
        this.closeBtns = null;
        this.backdrop = null;
        this.pane = null;
    }
    init() {
        this.overlay = document.getElementById(this.overlayId);
        if (!this.overlay) return !1;
        this.triggerBtn = document.getElementById(this.triggerBtnId);
        this.closeBtns = this.overlay?.querySelectorAll(".details-overlay-close");
        this.backdrop = this.overlay?.querySelector(".details-overlay-backdrop");
        this.pane = this.overlay?.querySelector(".details-overlay-pane");
        this.setupEventListeners();
        this.customInit(this);
        return !0;
    }
    setupEventListeners() {
        if (this.triggerBtn) this.triggerBtn.addEventListener("click", () => this.open());
        if (this.closeBtns) this.closeBtns.forEach(btn => btn.addEventListener("click", () => this.close()));
        if (this.backdrop) {
            this.backdrop.addEventListener("click", () => {
                this.close();
                const isSafariMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone;
                if (!isSafariMobile && this.pane && this.pane._cleanupSwipeHandler) setTimeout(() => this.pane._cleanupSwipeHandler(), 50);
            });
        }
        if (this.enableMobileSwipe && this.pane && isMobileDevice()) enableMobileSwipeToClose(this.pane, () => this.close());
    }
    open() {
        lockScroll();
        updateOverlayBackgrounds();
        this.overlay.classList.add("active");
        document.documentElement.classList.add("overlay-open");
        document.body.classList.add("overlay-open");
        if (this.pane) this.pane.style.display = "";
        closeDropdownMenu();
        this.onOpen(this);
    }
    close() {
        const isSafariMobile = /iPhone|iPad|iPod/.test(navigator.userAgent) && !window.navigator.standalone;
        if (this.backdrop) {
            if (isSafariMobile) {
                this.backdrop.style.backdropFilter = "none";
                this.backdrop.style.webkitBackdropFilter = "none";
                this.backdrop.style.transition = "opacity 0.2s ease-out, background-color 0.2s ease-out";
            } else {
                this.backdrop.style.transition = "backdrop-filter 0.3s cubic-bezier(0.32, 0.72, 0, 1), background-color 0.3s cubic-bezier(0.32, 0.72, 0, 1)";
                this.backdrop.style.backdropFilter = "";
            }
            this.backdrop.style.backgroundColor = "";
        }
        this.overlay.style.transition = isSafariMobile ? "opacity 0.2s ease-out" : "opacity 0.3s cubic-bezier(0.32, 0.72, 0, 1)";
        this.overlay.style.opacity = "0";
        const cleanupDuration = isSafariMobile ? 250 : 300;
        setTimeout(() => {
            this.overlay.classList.remove("active");
            this.overlay.style.opacity = "";
            this.overlay.style.transition = "";
            if (this.backdrop) {
                this.backdrop.style.transition = "";
                if (isSafariMobile) {
                    this.backdrop.style.backdropFilter = "";
                    this.backdrop.style.webkitBackdropFilter = "";
                }
            }
            document.documentElement.classList.remove("overlay-open");
            document.body.classList.remove("overlay-open");
            requestAnimationFrame(() => {
                unlockScroll();
                this.onClose(this);
            });
        }, cleanupDuration);
    }
}

function setupSettingsOverlay() {
    let openView = null;
    window.settingsManager = new OverlayManager({
        overlayId: "settings-overlay",
        triggerBtnId: "settings-btn",
        enableMobileSwipe: !0,
        onOpen: manager => {
            updateNavbarAvatar();
            if (window.auth.currentUser) {
                const currentUsernameDisplay = document.getElementById("settings-current-username"),
                    currentAvatarDisplay = document.getElementById("settings-current-avatar"),
                    profileStatusDisplay = document.getElementById("settings-profile-status");
                if (currentUsernameDisplay) currentUsernameDisplay.textContent = window.auth.currentUser.username;
                if (currentAvatarDisplay) currentAvatarDisplay.src = window.auth.currentUser.avatar_url || "/images/icon.png";
                let roleDisplay = "Member";
                const role = window.auth.currentUser.role || "user";
                if (role === "owner") roleDisplay = "Owner";
                else if (role === "admin") roleDisplay = "Admin";
                if (profileStatusDisplay) profileStatusDisplay.textContent = roleDisplay;
            } else {
                const currentUsernameDisplay = document.getElementById("settings-current-username"),
                    currentAvatarDisplay = document.getElementById("settings-current-avatar"),
                    profileStatusDisplay = document.getElementById("settings-profile-status");
                if (currentUsernameDisplay) currentUsernameDisplay.textContent = "Guest";
                if (currentAvatarDisplay) currentAvatarDisplay.src = "/images/icon.png";
                if (profileStatusDisplay) profileStatusDisplay.textContent = "Not Logged In";
            }
            const logoutBtn = document.getElementById("settings-logout-btn");
            if (logoutBtn) {
                const container = logoutBtn.closest(".settings-list-group");
                if (container) container.style.display = window.auth.isGuest() ? "none" : "flex";
            }
            if (window.innerWidth >= 910) {
                const firstNavItem = document.querySelector(".settings-list-item[data-target]");
                if (firstNavItem && openView) firstNavItem.click();
                else if (openView) openView("settings-appearance-view", "Appearance");
            } else if (openView) openView("settings-main-view");
        },
        customInit: manager => {
            const overlay = manager.overlay,
                mainView = document.getElementById("settings-main-view"),
                backBtn = document.getElementById("settings-back-btn"),
                titleEl = document.getElementById("settings-title"),
                navButtons = document.querySelectorAll(".settings-list-item[data-target]"),
                views = document.querySelectorAll(".settings-view"),
                editProfileBtn = document.getElementById("edit-profile-btn"),
                avatarBadge = document.querySelector(".avatar-edit-badge"),
                avatarInput = document.getElementById("avatar-upload-input"),
                triggerUploadBtn = document.getElementById("trigger-avatar-upload"),
                customUploadBtn = document.getElementById("custom-upload-trigger"),
                previewAvatar = document.getElementById("preview-avatar-large"),
                usernameInput = document.getElementById("edit-username-input"),
                saveProfileBtn = document.getElementById("save-profile-btn"),
                avatarPresets = document.querySelectorAll(".avatar-preset"),
                currentAvatarDisplay = document.getElementById("settings-current-avatar"),
                currentUsernameDisplay = document.getElementById("settings-current-username"),
                logoutBtn = document.getElementById("settings-logout-btn");
            let selectedAvatarUrl = null;
            openView = (targetId, title) => {
                const isDesktop = window.innerWidth >= 910;
                views.forEach(v => v.classList.remove("active"));
                const target = document.getElementById(targetId);
                if (isDesktop) {
                    if (targetId === "settings-main-view") return;
                    if (target) target.classList.add("active");
                    navButtons.forEach(btn => btn.classList.toggle("selected", btn.dataset.target === targetId));
                } else {
                    if (target) target.classList.add("active");
                    if (targetId === "settings-main-view") {
                        backBtn.classList.add("hidden");
                        titleEl.textContent = "Settings";
                    } else {
                        backBtn.classList.remove("hidden");
                        titleEl.textContent = title;
                    }
                }
                const scrollContainer = overlay.querySelector(".details-overlay-scroll-container");
                if (scrollContainer && !isDesktop) scrollContainer.scrollTop = 0;
            };
            navButtons.forEach(btn => btn.addEventListener("click", () => openView(btn.dataset.target, btn.querySelector(".list-item-label").textContent)));
            if (backBtn) backBtn.addEventListener("click", () => openView("settings-main-view"));
            if (triggerUploadBtn && avatarInput) triggerUploadBtn.addEventListener("click", () => avatarInput.click());
            if (customUploadBtn && avatarInput) customUploadBtn.addEventListener("click", () => avatarInput.click());
            const openProfileEditor = () => {
                if (window.auth.isGuest()) {
                    showNotification("Profile editing is not available in guest mode.", "info");
                    return;
                }
                if (usernameInput) usernameInput.value = window.auth.currentUser.username;
                if (previewAvatar) previewAvatar.src = window.auth.currentUser.avatar_url || "/images/icon.png";
                selectedAvatarUrl = window.auth.currentUser.avatar_url;
                avatarPresets.forEach(p => p.classList.remove("selected"));
                openView("settings-profile-edit-view", "Edit Profile");
            };
            if (editProfileBtn) editProfileBtn.addEventListener("click", openProfileEditor);
            if (avatarBadge) avatarBadge.addEventListener("click", openProfileEditor);
            if (avatarInput) avatarInput.addEventListener("change", e => {
                const file = e.target.files[0];
                if (file) {
                    if (file.size > 2.5 * 1024 * 1024) {
                        showNotification("Image size must be less than 2.5MB", "error");
                        return;
                    }
                    const reader = new FileReader;
                    reader.onload = ev => {
                        if (previewAvatar) previewAvatar.src = ev.target.result;
                        selectedAvatarUrl = ev.target.result;
                        avatarPresets.forEach(p => p.classList.remove("selected"));
                    };
                    reader.readAsDataURL(file);
                }
            });
            avatarPresets.forEach(preset => preset.addEventListener("click", () => {
                avatarPresets.forEach(p => p.classList.remove("selected"));
                preset.classList.add("selected");
                const src = preset.dataset.src;
                if (previewAvatar) previewAvatar.src = src;
                selectedAvatarUrl = src;
            }));
            if (saveProfileBtn) saveProfileBtn.addEventListener("click", async () => {
                const newUsername = usernameInput.value.trim();
                if (newUsername.length < 3) {
                    showNotification("Username must be at least 3 characters", "error");
                    return;
                }
                saveProfileBtn.disabled = !0;
                saveProfileBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Saving...';
                try {
                    await window.auth.updateProfile(newUsername, selectedAvatarUrl);
                    if (currentUsernameDisplay) currentUsernameDisplay.textContent = newUsername;
                    if (currentAvatarDisplay) currentAvatarDisplay.src = selectedAvatarUrl || "/images/icon.png";
                    updateNavbarAvatar();
                    const hamburger = document.getElementById("hamburgerBtn");
                    if (hamburger) hamburger.classList.add("avatar-active");
                    if (window.innerWidth < 910) openView("settings-main-view");
                    showNotification("Profile updated successfully", "success");
                } catch (e) {
                    showNotification(e.message, "error");
                } finally {
                    saveProfileBtn.disabled = !1;
                    saveProfileBtn.textContent = "Save Changes";
                }
            });
            if (logoutBtn) logoutBtn.addEventListener("click", () => {
                manager.close();
                window.auth.logout();
            });
            const discordBtn = document.getElementById("settings-discord-btn");
            if (discordBtn) {
                const container = discordBtn.closest(".settings-list-group");
                if (container) container.style.display = "none";
            }
            const elements = {
                carousel: document.getElementById("setting-carousel-toggle"),
                textTitles: document.getElementById("setting-text-titles-toggle"),
                trailer: document.getElementById("setting-trailer-toggle"),
                source: document.getElementById("setting-player-source"),
                lowQuality: document.getElementById("setting-low-quality-toggle"),
                homeFeeds: document.getElementById("setting-home-feeds-toggle"),
                reducedMotion: document.getElementById("setting-reduced-motion-toggle"),
                dynamicColoring: document.getElementById("setting-dynamic-coloring-toggle"),
                region: document.getElementById("setting-region-select"),
                hideHistory: document.getElementById("setting-hide-history-toggle"),
                detailsModal: document.getElementById("setting-details-modal-toggle"),
                fontSize: document.getElementById("setting-font-size"),
                blurIntensity: document.getElementById("setting-blur-intensity"),
                blurVal: document.getElementById("setting-blur-val"),
                fontSizeVal: document.getElementById("setting-font-size-val"),
                openDyslexic: document.getElementById("setting-opendyslexic-toggle"),
                incognito: document.getElementById("setting-incognito-toggle"),
                exportBtn: document.getElementById("setting-export-btn"),
                clearCacheBtn: document.getElementById("setting-clear-cache-btn")
            };
            const addListener = (el, key, isCheck = !0) => {
                if (el) {
                    el.removeEventListener("change", el._handler);
                    el._handler = e => window.handleSettingChange(key, isCheck ? e.target.checked : e.target.value);
                    el.addEventListener("change", el._handler);
                    const val = window.auth.getSetting(key);
                    if (val !== null) {
                        if (isCheck) el.checked = val;
                        else el.value = val;
                    }
                }
            };
            addListener(elements.carousel, "vyla_carousel_enabled");
            addListener(elements.textTitles, "vyla_text_titles");
            addListener(elements.trailer, "vylaTrailerBackground");
            addListener(elements.lowQuality, "vyla_low_quality_images");
            addListener(elements.homeFeeds, "vyla_show_home_feeds");
            addListener(elements.detailsModal, "vyla_show_details_modal");
            addListener(elements.reducedMotion, "vyla_reduced_motion");
            addListener(elements.dynamicColoring, "vyla_dynamic_coloring");
            addListener(elements.hideHistory, "vyla_hide_continue_watching");
            addListener(elements.source, "vylaPlayerSource", !1);
            addListener(elements.region, "vyla_region", !1);
            addListener(elements.openDyslexic, "vyla_opendyslexic");
            addListener(elements.incognito, "vyla_incognito");
            if (elements.fontSize) {
                elements.fontSize.value = window.auth.getSetting("vyla_font_size", 14.5);
                if (elements.fontSizeVal) elements.fontSizeVal.textContent = elements.fontSize.value;
                elements.fontSize.addEventListener("input", e => {
                    if (elements.fontSizeVal) elements.fontSizeVal.textContent = e.target.value;
                    window.handleSettingChange("vyla_font_size", e.target.value);
                });
            }
            if (elements.blurIntensity) {
                elements.blurIntensity.value = window.auth.getSetting("vyla_blur_intensity", 1);
                if (elements.blurVal) elements.blurVal.textContent = elements.blurIntensity.value;
                elements.blurIntensity.addEventListener("input", e => {
                    if (elements.blurVal) elements.blurVal.textContent = e.target.value;
                    window.handleSettingChange("vyla_blur_intensity", e.target.value);
                });
            }
            const themeOptions = document.querySelectorAll(".theme-option");
            themeOptions.forEach(opt => {
                opt.onclick = () => {
                    themeOptions.forEach(b => b.classList.remove("active"));
                    opt.classList.add("active");
                    window.handleSettingChange("vyla_theme", opt.dataset.theme);
                };
                if (opt.dataset.theme === window.auth.getSetting("vyla_theme", "default")) opt.classList.add("active");
            });
            if (elements.source) {
                elements.source.innerHTML = "";
                PLAYER_SOURCES_CONFIG.forEach(s => {
                    const opt = document.createElement("option");
                    opt.value = s.id;
                    opt.textContent = s.name + (s.isFrench ? " (FR)" : "");
                    elements.source.appendChild(opt);
                });
                elements.source.value = window.auth.getSetting("vylaPlayerSource", PLAYER_SOURCES_CONFIG[0].id);
            }
            const langSelect = document.getElementById("setting-language-select");
            if (langSelect) {
                langSelect.value = window.auth.getSetting("vyla_language", "en");
                langSelect.addEventListener("change", () => {
                    const lang = langSelect.value;
                    window.auth.updateSetting("vyla_language", lang);
                    if (localStorage) localStorage.setItem(`vyla_language_${window.location.hostname}`, lang);
                    setLangCookie(lang);
                    window.location.reload();
                });
            }
            if (elements.exportBtn) elements.exportBtn.onclick = () => {
                const data = {
                    favorites: window.auth.currentUser.favorites || [],
                    watchLater: window.auth.currentUser.watchLater || [],
                    history: window.auth.currentUser.watchProgress || {}
                },
                    blob = new Blob([JSON.stringify(data, null, 2)], {
                        type: "application/json"
                    }),
                    url = URL.createObjectURL(blob),
                    a = document.createElement("a");
                a.href = url;
                a.download = `vyla_data_${Date.now()}.json`;
                a.click();
                URL.revokeObjectURL(url);
            };
            if (elements.clearCacheBtn) elements.clearCacheBtn.onclick = async () => {
                try {
                    const confirmed = await window.auth.showCustomConfirm({
                        title: "Clear Local Data?",
                        message: "This will permanently delete all LOCAL data only: favorites, watch later, watch progress, settings, and cached files. Your account data on the server will NOT be affected. This action cannot be undone.",
                        okText: "Clear Local Data",
                        isDestructive: !0
                    });
                    if (!confirmed) return;
                    elements.clearCacheBtn.disabled = !0;
                    if (localStorage) localStorage.clear();
                    if (sessionStorage) sessionStorage.clear();
                    if ("indexedDB" in window) {
                        const databases = await indexedDB.databases();
                        await Promise.all(databases.map(db => indexedDB.deleteDatabase(db.name)));
                    }
                    if ("caches" in window) {
                        const cacheNames = await caches.keys();
                        await Promise.all(cacheNames.map(cacheName => caches.delete(cacheName)));
                    }
                    if ("serviceWorker" in navigator) {
                        const registrations = await navigator.serviceWorker.getRegistrations();
                        await Promise.all(registrations.map(registration => registration.unregister()));
                    }
                    document.cookie.split(";").forEach(cookie => {
                        const eqPos = cookie.indexOf("="),
                            name = eqPos > -1 ? cookie.substr(0, eqPos) : cookie;
                        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
                        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=${window.location.hostname}`;
                        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/;domain=.${window.location.hostname}`;
                    });
                    if (window.location.search) window.history.replaceState({}, document.title, window.location.origin + window.location.pathname);
                    await window.auth.showCustomConfirm({
                        title: "Data Cleared Successfully",
                        message: "All site data has been permanently deleted. The page will now reload to a fresh state.",
                        okText: "OK",
                        showCancel: !1
                    });
                    window.location.reload();
                } catch (error) {
                    elements.clearCacheBtn.textContent = "Error!";
                    elements.clearCacheBtn.disabled = !1;
                }
            };
            setupOverlayScrollFade(overlay);
        }
    });
    settingsManager.init();
    return settingsManager;
}

getElement = id => document.getElementById(id);

function cacheDOMElements() {
    navbarInlineSearchInput = getElement("navbarInlineSearchInput");
    const heroSearchInput = getElement("heroSearchInput");
    if (navbarInlineSearchInput) {
        const searchPlaceholders = ["What would you like to watch?", "Search for movies or TV shows...", "Find your next favorite...", "Explore the Vyla library...", "Looking for something specific?", "Curious about a movie?", "Enter a title...", "What are you in the mood for?", "Search by genre, actor, or director...", "Discover something new...", "Browse our curated collections...", "Find a classic, a new release, or a hidden gem...", "Looking for a specific actor or show?", "What's streaming tonight?", "Start typing to explore...", "Enter a keyword...", "Uncover your next obsession..."],
            randomPlaceholder = searchPlaceholders[Math.floor(Math.random() * searchPlaceholders.length)];
        navbarInlineSearchInput.placeholder = randomPlaceholder;
        navbarInlineSearchInput.style.textOverflow = "ellipsis";
        if (heroSearchInput) heroSearchInput.placeholder = randomPlaceholder;
    }
    hamburgerBtn = getElement("hamburgerBtn");
    dropdownMenu = getElement("topbarDropdown");
    navbarBrandAndBack = getElement("navbarBrandAndBack");
    mainNavbar = getElement("mainNavbar");
    homePageHeroBanner = getElement("homePageHeroBanner");
    heroBannerBackground = getElement("heroBannerBackground");
    heroBannerTitle = getElement("heroBannerTitle");
    heroBannerOverview = getElement("heroBannerOverview");
    heroBannerPlayBtn = getElement("heroBannerPlayBtn");
    heroBannerMoreInfoBtn = getElement("heroBannerMoreInfoBtn");
    heroCarouselNav = getElement("heroCarouselNav");
    heroTrailerToggleBtn = getElement("hero-trailer-toggle-btn");
    homeTabs = getElement("home-tabs");
    mainContentContainer = getElement("main-content-container");
    viewAllPage = getElement("view-all-page");
    if (mainContentContainer && viewAllPage && mainContentContainer.contains(viewAllPage)) mainContentContainer.parentNode.insertBefore(viewAllPage, mainContentContainer.nextSibling);
    viewAllTitle = getElement("view-all-title");
    viewAllGrid = getElement("view-all-grid");
    viewAllBackBtn = getElement("view-all-back-btn");
    historyGrid = getElement("history-grid");
    clearHistoryBtn = getElement("clear-history-btn");
    favoritesGrid = getElement("favorites-grid");
    watchLaterGrid = getElement("watch-later-grid");
    awardsSeasonGrid = getElement("awards-season-grid");
    communityFavoritesGrid = getElement("community-favorites-grid");
    hboHighlightsGrid = getElement("hbo-highlights-grid");
    actionMoviesGrid = getElement("action-movies-grid");
    personalizedRecommendationsGrid = getElement("personalized-recommendations-grid");
    historySection = getElement("history-section");
    favoritesSection = getElement("favorites-section");
    watchLaterSection = getElement("watch-later-section");
    personalizedRecommendationsSection = getElement("personalized-recommendations-section");
    toastContainer = getElement("toast-container");
    trailerModal = getElement("media-preview-modal");
    trailerModalIframe = getElement("media-preview-iframe");
    detailsOverlay = getElement("details-overlay");
    if (detailsOverlay) {
        detailsOverlayPane = detailsOverlay.querySelector(".details-overlay-pane");
        detailsOverlayBackdrop = detailsOverlay.querySelector(".details-overlay-backdrop");
        detailsOverlayClose = detailsOverlay.querySelector(".details-overlay-close");
        detailsOverlayBackground = detailsOverlay.querySelector(".details-overlay-background");
        detailsOverlayBack = getElement("details-overlay-back");
        overlayTrailerToggleBtn = getElement("overlay-trailer-toggle-btn");
        detailsOverlayTitleContainer = getElement("details-overlay-title-container");
        detailsOverlayOverview = getElement("details-overlay-overview");
        overlayRatingBadge = getElement("overlay-rating-badge");
        overlayRating = getElement("overlay-rating");
        overlayYear = getElement("overlay-year");
        overlayRuntime = getElement("overlay-runtime");
        overlayGenresContainer = getElement("overlay-genres-container");
        overlayPlayBtn = getElement("overlay-play-btn");
        overlayFavoriteBtn = getElement("overlay-favorite-btn");
        overlayWatchLaterBtn = getElement("overlay-watch-later-btn");
        overlayDownloadBtn = getElement("overlay-download-btn");
        overlayCastGrid = getElement("overlay-cast-grid");
        overlayEpisodesSection = getElement("overlay-episodes-section");
        overlaySeasonSelect = getElement("overlay-season-select");
        overlayEpisodesGrid = getElement("overlay-episodes-grid");
        overlayTrailersSection = getElement("overlay-trailers-section");
        overlayTrailersGrid = getElement("overlay-overlay-grid");
        overlayCastSection = getElement("overlay-cast-section");
        overlayRelatedSection = getElement("overlay-related-section");
    }
}
async function fetchSources(type, id, seasonNum, episodeNum, retries = 2) {
    const cacheKey = `sources_${type}_${id}_${seasonNum}_${episodeNum}`;
    const cached = await fetchAndCache(cacheKey, async () => {
        const base = "https://missourimonster-vyla.hf.space",
            endpoint = type === "tv" ? "tv" : "movie";
        let url = `${base}/api/download/${endpoint}?id=${id}`;
        if (type === "tv") url += `&season=${seasonNum ?? 1}&episode=${episodeNum ?? 1}`;
        for (let i = 0; i < retries; i++) {
            try {
                const res = await fetchWithTimeout(url, {}, 15000),
                    data = await res.json();
                if (data.success && Array.isArray(data.sources) && data.sources.length > 0) return data.sources;
                if (i < retries - 1) await new Promise(r => setTimeout(r, 2000));
            } catch (error) {
                if (i < retries - 1) await new Promise(r => setTimeout(r, 2000));
            }
        }
        return [];
    }, 30);
    return cached || [];
}
async function fetchDownloads(type, id, seasonNum, episodeNum, retries = 2) {
    const cacheKey = `downloads_${type}_${id}_${seasonNum}_${episodeNum}`;
    const cached = await fetchAndCache(cacheKey, async () => {
        const base = "https://missourimonster-vyla.hf.space",
            url = type === "tv" ? `${base}/api/downloads/tv/${id}/${seasonNum ?? 1}/${episodeNum ?? 1}` : `${base}/api/downloads/movie/${id}`;
        for (let i = 0; i < retries; i++) {
            try {
                const res = await fetchWithTimeout(url, {}, 15000);
                if (!res.ok) {
                    if (i < retries - 1) await new Promise(r => setTimeout(r, 2000));
                    continue;
                }
                const data = await res.json(),
                    downloads = data.downloads;
                if (Array.isArray(downloads) && downloads.length > 0) return downloads.map(d => ({
                    quality: d.quality,
                    size: d.size,
                    format: d.format,
                    resolvedUrl: d.url
                }));
                if (i < retries - 1) await new Promise(r => setTimeout(r, 2000));
            } catch (error) {
                if (i < retries - 1) await new Promise(r => setTimeout(r, 2000));
            }
        }
        return [];
    }, 30);
    return cached || [];
}
async function handleDownload(type, id, title, seasonNum = null, episodeNum = null) {
    if (!DOWNLOADS_ENABLED) {
        window.showNotification("Downloads are currently disabled.", "error", 3000);
        return;
    }
    if (window.downloadInProgress) return;
    window.downloadInProgress = !0;
    try {
        window.showNotification("Searching for downloadable files...", "info", 3000);
        const downloads = await fetchDownloads(type, id, seasonNum, episodeNum);
        if (!downloads.length) {
            window.showNotification("No downloads available.", "error", 4000);
            return;
        }
        window.showNotification(`${downloads.length} qualities found!`, "success", 3000);
        buildQualitySelector(downloads, title);
    } catch (err) {
        window.showNotification("Failed to fetch download links.", "error", 4000);
    } finally {
        window.downloadInProgress = !1;
    }
}

function buildQualitySelector(sources, title) {
    document.getElementById("download-dropdown-wrapper")?.remove();
    const wrapper = document.createElement("div");
    wrapper.id = "download-dropdown-wrapper";
    wrapper.className = "custom-select-wrapper";
    wrapper.innerHTML = `<i class="fas fa-download"></i><span class="selected-source-text">Select Quality</span><select id="overlay-download-select"><option value="">Select Quality...</option></select>`;
    const select = wrapper.querySelector("select");
    sources.forEach((s, i) => {
        const opt = document.createElement("option");
        opt.value = i;
        opt.textContent = `Quality ${s.quality || "Unknown"} · ${s.size || ""} · ${(s.format || "").toUpperCase()}`;
        select.appendChild(opt);
    });
    select.addEventListener("change", () => {
        const idx = select.value;
        if (idx === "") return;
        const source = sources[Number(idx)];
        if (!source) return;
        window.showNotification("Download started!", "success");
        window.location.href = source.resolvedUrl;
    });
    const isMobile = window.innerWidth <= 909,
        mobileContainer = document.getElementById("mobile-source-container");
    if (isMobile && mobileContainer) mobileContainer.appendChild(wrapper);
    else {
        const targetBtn = document.getElementById("overlay-download-btn") ?? window.overlayDownloadBtn;
        if (targetBtn) {
            targetBtn.style.display = "none";
            targetBtn.insertAdjacentElement("afterend", wrapper);
        } else document.body.appendChild(wrapper);
    }
}

function setupHomeTabDropdowns() {
    const region = window.auth ? window.auth.getSetting("vyla_region", "US") : "US",
        movieProviderSelect = document.getElementById("movies-provider-select"),
        movieGenreSelect = document.getElementById("movies-genre-select"),
        tvProviderSelect = document.getElementById("tv-provider-select"),
        tvGenreSelect = document.getElementById("tv-genre-select");
    if (!movieProviderSelect && !movieGenreSelect && !tvProviderSelect && !tvGenreSelect) return;
    const providers = [{
        id: 8,
        name: "Netflix"
    }, {
        id: 9,
        name: "Prime Video"
    }, {
        id: 337,
        name: "Disney+"
    }, {
        id: 384,
        name: "Max (HBO Max)"
    }, {
        id: 350,
        name: "Apple TV+"
    }, {
        id: 15,
        name: "Hulu"
    }, {
        id: 531,
        name: "Paramount+"
    }],
        movieGenres = [{
            id: 28,
            name: "Action"
        }, {
            id: 12,
            name: "Adventure"
        }, {
            id: 16,
            name: "Animation"
        }, {
            id: 35,
            name: "Comedy"
        }, {
            id: 80,
            name: "Crime"
        }, {
            id: 99,
            name: "Documentary"
        }, {
            id: 18,
            name: "Drama"
        }, {
            id: 10751,
            name: "Family"
        }, {
            id: 14,
            name: "Fantasy"
        }, {
            id: 36,
            name: "History"
        }, {
            id: 27,
            name: "Horror"
        }, {
            id: 10402,
            name: "Music"
        }, {
            id: 9648,
            name: "Mystery"
        }, {
            id: 10749,
            name: "Romance"
        }, {
            id: 878,
            name: "Science Fiction"
        }, {
            id: 10770,
            name: "TV Movie"
        }, {
            id: 53,
            name: "Thriller"
        }, {
            id: 10752,
            name: "War"
        }, {
            id: 37,
            name: "Western"
        }],
        tvGenres = [{
            id: 10759,
            name: "Action & Adventure"
        }, {
            id: 16,
            name: "Animation"
        }, {
            id: 35,
            name: "Comedy"
        }, {
            id: 80,
            name: "Crime"
        }, {
            id: 99,
            name: "Documentary"
        }, {
            id: 18,
            name: "Drama"
        }, {
            id: 10751,
            name: "Family"
        }, {
            id: 10765,
            name: "Fantasy & Sci-Fi"
        }, {
            id: 10768,
            name: "History"
        }, {
            id: 27,
            name: "Horror"
        }, {
            id: 10402,
            name: "Music"
        }, {
            id: 9648,
            name: "Mystery"
        }, {
            id: 10749,
            name: "Romance"
        }, {
            id: 53,
            name: "Thriller"
        }, {
            id: 10770,
            name: "TV Movie"
        }, {
            id: 10752,
            name: "War & Politics"
        }, {
            id: 37,
            name: "Western"
        }];
    const populateSelect = (select, options) => {
        if (!select) return;
        select.innerHTML = "";
        options.forEach(option => {
            const opt = document.createElement("option");
            opt.value = option.id;
            opt.textContent = option.name;
            select.appendChild(opt);
        });
    };
    populateSelect(movieProviderSelect, providers);
    populateSelect(tvProviderSelect, providers);
    populateSelect(movieGenreSelect, movieGenres);
    populateSelect(tvGenreSelect, tvGenres);
    const createChangeListener = (selectId, gridId, titleId, selectedId, type, discoverType, paramKey, viewAllId) => {
        const select = document.getElementById(selectId);
        if (!select) return;
        select.addEventListener("change", async e => {
            const currentRegion = window.auth ? window.auth.getSetting("vyla_region", "US") : "US",
                grid = document.getElementById(gridId),
                title = document.getElementById(titleId),
                selectedText = document.getElementById(selectedId),
                viewAllLink = document.getElementById(viewAllId),
                selectedOption = e.target.options[e.target.selectedIndex],
                newTitle = `${type} ${paramKey === "with_networks" ? "On" : "In"} ${selectedOption.textContent}`;
            if (title) title.textContent = newTitle;
            if (selectedText) selectedText.textContent = selectedOption.textContent;
            const params = {
                sort_by: "popularity.desc",
                watch_region: currentRegion
            };
            params[paramKey] = e.target.value;
            if (viewAllLink) {
                viewAllLink.dataset.title = newTitle;
                viewAllLink.dataset.params = JSON.stringify(params);
            }
            renderSkeletonGrid(grid, 15);
            const data = await fetchFromTMDB(`/discover/${discoverType}`, params);
            renderContentGrid(grid, data?.results?.slice(0, 15), "Nothing found.");
        });
    };
    createChangeListener("movies-provider-select", "movies-provider-grid", "movies-provider-title", "movies-provider-selected", "Movies", "movie", "with_watch_providers", "movies-provider-view-all");
    createChangeListener("movies-genre-select", "movies-genre-grid", "movies-genre-title", "movies-genre-selected", "", "movie", "with_genres", "movies-genre-view-all");
    createChangeListener("tv-provider-select", "tv-provider-grid", "tv-provider-title", "tv-provider-selected", "Shows", "tv", "with_networks", "tv-provider-view-all");
    createChangeListener("tv-genre-select", "tv-genre-grid", "tv-genre-title", "tv-genre-selected", "", "tv", "with_genres", "tv-genre-view-all");
}

STORAGE_KEY_TRAILER_BACKGROUND = "vylaTrailerBackground",
    TMDB_IMAGE_BASE_URL_POSTER = "https://image.tmdb.org/t/p/w780",
    TMDB_IMAGE_BASE_URL_BACKDROP = "https://image.tmdb.org/t/p/original",
    TMDB_IMAGE_BASE_URL_ORIGINAL = "https://image.tmdb.org/t/p/original",
    LOCAL_SVG_PLACEHOLDER_CARD = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 180 270%22%3E%3Crect width=%22180%22 height=%22270%22 fill=%22%23000%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-family=%22sans-serif%22 font-size=%2216px%22 fill=%22%23777%22%3ENo Poster%3C/text%3E%3C/svg%3E",
    LOCAL_SVG_PLACEHOLDER_EPISODE = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 250 141%22%3E%3Crect width=%22250%22 height=%22141%22 fill=%22%23000%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-family=%22sans-serif%22 font-size=%2214px%22 fill=%22%23777%22%3ENo Image%3C/text%3E%3C/svg%3E",
    LOCAL_SVG_PLACEHOLDER_CAST = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 150%22%3E%3Crect width=%22100%22 height=%22150%22 fill=%22%23000%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-family=%22sans-serif%22 font-size=%2212px%22 fill=%22%23777%22%3ENo Pic%3C/text%3E%3C/svg%3E",
    LOCAL_SVG_PLACEHOLDER_TRAILER = "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 250 141%22%3E%3Crect width=%22250%22 height=%22141%22 fill=%22%23000%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 font-family=%22sans-serif%22 font-size=%2214px%22 fill=%22%23777%22%3ETrailer%3C/text%3E%3C/svg%3E",
    DEFAULT_HERO_IMAGE_PATH = "../images/background.png";

CURATED_COLLECTIONS = [{
    id: 28,
    name: "Action",
    description: "Experience heart-pounding excitement with explosive blockbusters, martial arts epics, and high-octane thrill rides that keep you on the edge of your seat.",
    type: "movie"
},
{
    id: 35,
    name: "Comedy",
    description: "Laugh out loud with hilarious comedies, witty stand-up specials, and feel-good films that guarantee smiles and entertainment for everyone.",
    type: "movie"
},
{
    id: 18,
    name: "Drama",
    description: "Immerse yourself in powerful storytelling with compelling characters, emotional journeys, and thought-provoking narratives that touch the heart.",
    type: "movie"
},
{
    id: 878,
    name: "Science Fiction",
    description: "Explore futuristic worlds, advanced technology, and mind-bending concepts that push the boundaries of imagination and scientific possibility.",
    type: "movie"
},
{
    id: 27,
    name: "Horror",
    description: "Brave spine-chilling tales of terror, supernatural encounters, and psychological thrillers that will haunt your dreams and test your courage.",
    type: "movie"
},
{
    id: 10749,
    name: "Romance",
    description: "Fall in love with enchanting love stories, passionate relationships, and heartwarming tales that celebrate the power of human connection.",
    type: "movie"
},
{
    id: 99,
    name: "Documentary",
    description: "Explore fascinating real-world stories, from nature documentaries and true crime to biographical films and investigative journalism.",
    type: "movie"
},
{
    id: 16,
    name: "Animation",
    description: "Discover stunning animated worlds, beloved characters, and visually spectacular stories that captivate audiences of all ages.",
    type: "movie"
},
{
    id: 53,
    name: "Thriller",
    description: "Experience suspenseful mysteries, psychological tension, and gripping plots that will keep you guessing until the very end.",
    type: "movie"
},
{
    id: 14,
    name: "Fantasy",
    description: "Enter magical realms filled with mythical creatures, epic quests, and enchanting adventures that transport you beyond reality.",
    type: "movie"
}
];
async function fetchWithTimeout(resource, options = {}, timeout = 15000) {
    const controller = new AbortController(),
        id = setTimeout(() => controller.abort(), timeout);
    if (options.signal) options.signal.addEventListener("abort", () => controller.abort());
    try {
        const response = await fetch(resource, {
            ...options,
            signal: controller.signal
        });
        clearTimeout(id);
        return response;
    } catch (error) {
        clearTimeout(id);
        throw error;
    }
}

function escapeHTML(str) {
    if (typeof str !== "string") return "";
    return str.replace(/[&<>"']/g, match => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[match]));
}

function renderSkeletonGrid(container, count = 10) {
    if (!container) return;
    const oldGrids = container.querySelectorAll(".scroller-grid, .search-results-grid, #overlay-overlay-grid");
    oldGrids.forEach(g => {
        if (g._resizeObserver) g._resizeObserver.disconnect();
    });
    if (container._resizeObserver) container._resizeObserver.disconnect();
    container.innerHTML = "";
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
        const skeletonWrapper = document.createElement("div");
        skeletonWrapper.className = "content-card";
        const posterSkeleton = document.createElement("div");
        posterSkeleton.className = "skeleton-card";
        posterSkeleton.style.marginBottom = "var(--spacing-sm)";
        const infoSkeleton = document.createElement("div");
        infoSkeleton.className = "card-info";
        infoSkeleton.innerHTML = '<div class="skeleton-title-placeholder"></div><div class="skeleton-meta-placeholder"></div>';
        skeletonWrapper.appendChild(posterSkeleton);
        skeletonWrapper.appendChild(infoSkeleton);
        fragment.appendChild(skeletonWrapper);
    }
    container.appendChild(fragment);
}
async function fetchAndCache(key, fetchFunction, expiryInMinutes = 3) {
    try {
        const cachedItem = sessionStorage.getItem(key);
        if (cachedItem) {
            const {
                timestamp,
                data
            } = JSON.parse(cachedItem);
            if (Date.now() - timestamp <= (expiryInMinutes * 60 * 1000)) return data;
        }
    } catch (error) {
        sessionStorage.removeItem(key);
    }
    const freshData = await fetchFunction();
    if (freshData) {
        try {
            sessionStorage.setItem(key, JSON.stringify({
                timestamp: Date.now(),
                data: freshData
            }));
        } catch (error) {
            if (error.name === "QuotaExceededError" || (error.code && (error.code === 22 || error.code === 1014))) {
                const keysToRemove = [];
                for (let i = 0; i < sessionStorage.length; i++) {
                    const currentKey = sessionStorage.key(i);
                    if (currentKey && currentKey.startsWith("vyla_cache_")) keysToRemove.push(currentKey);
                }
                keysToRemove.forEach(k => sessionStorage.removeItem(k));
                try {
                    sessionStorage.setItem(key, JSON.stringify({
                        timestamp: Date.now(),
                        data: freshData
                    }));
                } catch (e) { }
            }
        }
    }
    return freshData;
}
let globalBannedList = [],
    currentViewAllState = {
        endpoint: "",
        params: {},
        title: "",
        page: 1
    },
    homePageCarousel = null,
    lastScrollY = 0,
    currentPlayerSource = PLAYER_SOURCES_CONFIG[0].id;

STORAGE_KEY_WATCH_PROGRESS = "Vyla_watch_progress",
    STORAGE_KEY_FAVORITES = "Vyla_favorites",
    STORAGE_KEY_WATCH_LATER = "Vyla_watch_later",
    STORAGE_KEY_PLAYER_SOURCE = "vylaPlayerSource";

currentPlayerState = {
    id: null,
    type: null,
    title: null,
    season: null,
    episode: null,
    poster_path: null
};
let activePageHeroConfig = null,
    defaultMetadata = {},
    currentOverlayController = null,
    syncHistoryTimeout = null,
    castProfileImage, castName, castKnownFor, castBirthday, castBirthplace, castBiography, castFilmographyGrid, filmographyFilter, filmographySort, fullFilmography = [];
let _lastSyncedProgress = {};

function requestHistorySync() {
    clearTimeout(syncHistoryTimeout);
    syncHistoryTimeout = setTimeout(() => {
        if (window.auth && typeof window.auth.syncWatchProgress === "function") window.auth.syncWatchProgress();
    }, 30000);
}

function getImagePath(path, sizeCode = "s") {
    if (!path) return null;
    if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("images/") || path.startsWith("/images/") || path.startsWith("./") || path.startsWith("../")) return path;
    const cleanPath = path.startsWith("/") ? path.substring(1) : path,
        isLowQuality = window.auth ? window.auth.getSetting("vyla_low_quality_images", !1) : !1;
    let baseUrl;
    switch (sizeCode) {
        case "l":
            baseUrl = isLowQuality ? "https://image.tmdb.org/t/p/w780" : TMDB_IMAGE_BASE_URL_BACKDROP;
            break;
        case "o":
            baseUrl = isLowQuality ? "https://image.tmdb.org/t/p/w500" : TMDB_IMAGE_BASE_URL_ORIGINAL;
            break;
        case "s":
        default:
            baseUrl = isLowQuality ? "https://image.tmdb.org/t/p/w342" : TMDB_IMAGE_BASE_URL_POSTER;
            break;
    }
    return `${baseUrl}/${cleanPath}`;
}

function renderCastSkeleton(container, count = 12) {
    if (!container) return;
    container.innerHTML = "";
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
        const skeleton = document.createElement("div");
        skeleton.className = "skeleton-cast-card";
        skeleton.innerHTML = '<div class="skeleton-avatar"></div><div class="skeleton-text"></div><div class="skeleton-text short"></div>';
        fragment.appendChild(skeleton);
    }
    container.appendChild(fragment);
}
async function updateOverlayHeader(data, type, logoObject = null) {
    if (detailsOverlay.dataset.id !== String(data.id)) return;
    const backdropPath = getImagePath(data.backdrop_path || data.poster_path, "l"),
        trailerEnabled = window.auth.getSetting(STORAGE_KEY_TRAILER_BACKGROUND, !1),
        ytVideos = data.videos?.results?.filter(v => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")) || [],
        trailerKey = ytVideos[0]?.key;
    if (backdropPath) {
        detailsOverlayBackground.style.backgroundImage = `url('${backdropPath}')`;
        detailsOverlayBackground.style.opacity = "1";
        const dynamicColoringEnabled = window.auth ? window.auth.getSetting("vyla_dynamic_coloring", !0) : !0;
        if (dynamicColoringEnabled) {
            extractDominantColor(backdropPath).then(colors => {
                if (colors && colors.primary) {
                    detailsOverlay.style.setProperty("--dynamic-overlay-bg-rgb", `${colors.primary.r}, ${colors.primary.g}, ${colors.primary.b}`);
                    if (detailsOverlayPane) detailsOverlayPane.classList.add("has-dynamic-bg");
                }
            });
        } else {
            detailsOverlay.style.removeProperty("--dynamic-overlay-bg-rgb");
            if (detailsOverlayPane) detailsOverlayPane.classList.remove("has-dynamic-bg");
        }
    }
    refreshOverlayTrailer(trailerKey, trailerEnabled);
    const finalLogoObject = logoObject || await getLogoPathForItem(type, data.id, data.images);
    if (detailsOverlay.dataset.id !== String(data.id)) return;
    detailsOverlayTitleContainer.innerHTML = "";
    const useTextTitles = window.auth.getSetting("vyla_text_titles", !1);
    if (!useTextTitles && finalLogoObject?.file_path) {
        const logoImg = document.createElement("img");
        logoImg.src = getImagePath(finalLogoObject.file_path, "o");
        if (finalLogoObject.aspect_ratio) logoImg.style.aspectRatio = finalLogoObject.aspect_ratio;
        detailsOverlayTitleContainer.appendChild(logoImg);
    } else {
        const titleH2 = document.createElement("h2");
        titleH2.textContent = data.name || data.title;
        detailsOverlayTitleContainer.appendChild(titleH2);
    }
    overlayRating.textContent = data.vote_average ? data.vote_average.toFixed(1) : "N/A";
    overlayYear.textContent = getYear(data.release_date || data.first_air_date);
    overlayRatingBadge.textContent = getContentRating(data);
}
if (typeof window.detailsCloseTimeout !== "undefined") clearTimeout(window.detailsCloseTimeout);
async function openDetailsOverlay(type, id, seasonNum = null, episodeNum = null, fromHistory = !1) {
    if (window.detailsCloseTimeout) {
        clearTimeout(window.detailsCloseTimeout);
        window.detailsCloseTimeout = null;
    }
    preserveCurrentBackground();
    updateOverlayBackgrounds();
    if (window.location.pathname.includes("/player") || !detailsOverlay || !detailsOverlayPane) return;
    if (currentOverlayController) currentOverlayController.abort();
    const controller = new AbortController();
    currentOverlayController = controller;
    const {
        signal
    } = controller;
    detailsOverlay.dataset.id = String(id);
    detailsOverlay.dataset.type = type;
    detailsOverlayPane.classList.add("loading-skeletons");
    detailsOverlayBackground.innerHTML = "";
    detailsOverlayBackground.style.backgroundImage = "none";
    detailsOverlayBackground.style.opacity = "0";
    detailsOverlayTitleContainer.innerHTML = '<div class="skeleton-title-image"></div>';
    document.getElementById("download-dropdown-wrapper")?.remove();
    if (typeof overlayDownloadBtn !== "undefined" && overlayDownloadBtn) overlayDownloadBtn.style.display = "";
    const mediaView = document.getElementById("media-details-view");
    if (mediaView) mediaView.classList.remove("hidden");
    lockScroll();
    detailsOverlay.classList.add("active");
    detailsOverlay.style.display = "flex";
    document.documentElement.classList.add("overlay-open");
    document.body.classList.add("overlay-open");
    await new Promise(r => setTimeout(r, 0));
    try {
        const data = await fetchFromTMDB(`/${type}/${id}`, {
            append_to_response: "credits,recommendations,images,videos,content_ratings,release_dates"
        }, signal);
        if (!data || signal.aborted || detailsOverlay.dataset.id !== String(id)) return;
        detailsOverlayPane.classList.remove("loading-skeletons");
        await updateOverlayHeader(data, type);
        if (detailsOverlay.dataset.id !== String(id)) return;
        const calculateDynamicPadding = () => {
            const headerContent = detailsOverlay.querySelector(".details-overlay-header-content");
            if (headerContent) headerContent.style.paddingBottom = "";
        };
        detailsOverlayOverview.textContent = data.overview || "No overview available.";
        if (overlayGenresContainer) {
            overlayGenresContainer.innerHTML = "";
            data.genres?.forEach(genre => {
                const pill = document.createElement("span");
                pill.className = "genre-pill";
                pill.textContent = genre.name;
                overlayGenresContainer.appendChild(pill);
            });
        }
        if (overlayPlayBtn) overlayPlayBtn.onclick = () => openTheatreMode(type, id, data.name || data.title, null, null, data.poster_path);
        if (overlayFavoriteBtn) overlayFavoriteBtn.onclick = () => toggleSavedItem("favorites", {
            id,
            type,
            title: data.name || data.title,
            poster_path: data.poster_path
        });
        if (overlayWatchLaterBtn) overlayWatchLaterBtn.onclick = () => toggleSavedItem("watchLater", {
            id,
            type,
            title: data.name || data.title,
            poster_path: data.poster_path
        });
        if (overlayDownloadBtn) overlayDownloadBtn.onclick = () => {
            if (!DOWNLOADS_ENABLED) {
                window.showNotification("Downloads are currently disabled.", "error", 3000);
                return;
            }
            handleDownload(type, id, data.name || data.title);
        };
        updateAllFavoriteAndWatchLaterIcons();
        calculateDynamicPadding();
        window.addEventListener("orientationchange", calculateDynamicPadding);
        window.addEventListener("resize", calculateDynamicPadding);
        if (type === "tv") {
            overlayEpisodesSection.classList.remove("hidden");
            loadOverlaySeasonsAndEpisodes(id, data.name, data.seasons, data.poster_path);
        } else overlayEpisodesSection.classList.add("hidden");
        loadOverlayTrailers(overlayTrailersSection, data.videos);
        loadOverlayRelated(overlayRelatedSection, data.recommendations);
        loadCast(overlayCastGrid, data.credits);
        if (!fromHistory) {
            const url = new URL(window.location.href);
            url.searchParams.set("type", type);
            url.searchParams.set("id", id);
            if (seasonNum) url.searchParams.set("s", seasonNum);
            if (episodeNum) url.searchParams.set("e", episodeNum);
            url.searchParams.delete("castId");
            history.pushState({
                ...history.state,
                type,
                id,
                seasonNum,
                episodeNum
            }, "", url.href);
        }
    } catch (error) { }
}
async function loadCast(container, creditsData = null) {
    if (!container) return;
    const section = container.parentElement;
    if (!section) return;
    section.querySelectorAll(".scroller-arrow").forEach(el => el.remove());
    section.classList.remove("scroller-wrapper");
    container.classList.remove("scroller-grid");
    renderCastSkeleton(container);
    const hasCast = creditsData && creditsData.cast && creditsData.cast.length > 0,
        hasCrew = creditsData && creditsData.crew && creditsData.crew.length > 0;
    if (hasCast || hasCrew) {
        section.classList.add("scroller-wrapper");
        container.classList.add("scroller-grid");
        const prevBtn = document.createElement("button");
        prevBtn.className = "scroller-arrow prev";
        prevBtn.setAttribute("aria-label", "Previous cast member");
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
        const nextBtn = document.createElement("button");
        nextBtn.className = "scroller-arrow next";
        nextBtn.setAttribute("aria-label", "Next cast member");
        nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
        section.insertBefore(prevBtn, container);
        section.appendChild(nextBtn);
        container.innerHTML = "";
        const fragment = document.createDocumentFragment();
        if (hasCrew) {
            const directors = creditsData.crew.filter(member => member.job === "Director");
            directors.forEach(director => {
                const castCard = document.createElement("div");
                castCard.className = "cast-card director-card";
                castCard.setAttribute("role", "button");
                castCard.setAttribute("tabindex", "0");
                const profilePic = getImagePath(director.profile_path, "s") || LOCAL_SVG_PLACEHOLDER_CAST;
                castCard.innerHTML = `<img src="${profilePic}" alt="${director.name}" loading="eager" onerror="this.onerror=null;this.src='${LOCAL_SVG_PLACEHOLDER_CAST}';"><h4>${escapeHTML(director.name)}</h4><p>Director</p>`;
                fragment.appendChild(castCard);
            });
        }
        if (hasCast) {
            const castToShow = creditsData.cast.slice(0, 24);
            castToShow.forEach(member => {
                const castCard = document.createElement("div");
                castCard.className = "cast-card";
                castCard.setAttribute("role", "button");
                castCard.setAttribute("tabindex", "0");
                const profilePic = getImagePath(member.profile_path, "s") || LOCAL_SVG_PLACEHOLDER_CAST,
                    character = member.character || (member.roles && member.roles.length > 0 ? member.roles.map(r => r.character).join(", ") : "N/A");
                castCard.innerHTML = `<img src="${profilePic}" alt="${member.name}" loading="eager" onerror="this.onerror=null;this.src='${LOCAL_SVG_PLACEHOLDER_CAST}';"><h4>${escapeHTML(member.name)}</h4><p>${escapeHTML(character)}</p>`;
                fragment.appendChild(castCard);
            });
        }
        container.appendChild(fragment);
        setupGenericScroller(`#${section.id}`);
    } else container.innerHTML = '<div class="empty-state"><p class="empty-state-title">No Cast Information</p><p class="empty-state-subtitle">Cast details are not available for this item.</p></div>';
}
async function getLogoPathForItem(type, id, existingImagesObject = null) {
    let imagesData = existingImagesObject;
    if (!imagesData || !imagesData.logos || !imagesData.logos.length) {
        try {
            imagesData = await fetchFromTMDB(`/${type}/${id}/images`, {
                include_image_language: "en,null,zh,zh-CN,zh-TW,ja,ko,fr,es,de,pt,ru,it,hi,ar,cs,da,nl,fi,he,hu,id,ms,no,fa,pl,ro,sk,sv,th,tr,vi,uk,el,bg"
            });
        } catch (error) {
            return null;
        }
    }
    if (!imagesData?.logos?.length) return null;
    const logos = imagesData.logos;
    logos.sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));
    const getBest = list => {
        if (!list || !list.length) return null;
        return list.find(l => l.file_path.endsWith(".svg")) || list[0];
    };
    const enLogos = logos.filter(l => l.iso_639_1 === "en"),
        nullLogos = logos.filter(l => !l.iso_639_1 || l.iso_639_1 === "null" || l.iso_639_1 === "xx" || l.iso_639_1 === "none"),
        zhLogos = logos.filter(l => l.iso_639_1 === "zh" || l.iso_639_1 === "zh-CN" || l.iso_639_1 === "cn"),
        eoLogos = logos.filter(l => l.iso_639_1 === "eo");
    return getBest(enLogos) || getBest(nullLogos) || getBest(zhLogos) || getBest(eoLogos) || getBest(logos) || null;
}

_colorCanvas = document.createElement("canvas"),
    _colorCtx = _colorCanvas.getContext("2d", {
        willReadFrequently: !0
    });
_colorCanvas.width = 64;
_colorCanvas.height = 64;

function applyHeroColor(rgb) {
    if (!rgb) {
        window.heroColorRgb = null;
        if (!document.body.classList.contains("view-all-mode")) document.body.style.removeProperty("--current-body-bg");
        return;
    }
    window.heroColorRgb = rgb;
    const scrollY = window.scrollY,
        ratio = Math.min(scrollY / window.innerHeight, 1),
        defaultBg = getComputedStyle(document.documentElement).getPropertyValue("--background-color-page").trim().split(",").map(Number),
        currentR = Math.round(rgb.r + (defaultBg[0] - rgb.r) * ratio),
        currentG = Math.round(rgb.g + (defaultBg[1] - rgb.g) * ratio),
        currentB = Math.round(rgb.b + (defaultBg[2] - rgb.b) * ratio);
    document.body.style.setProperty("--current-body-bg", `${currentR}, ${currentG}, ${currentB}`);
}

function extractDominantColor(imageUrl) {
    return new Promise(resolve => {
        if (!imageUrl) return resolve(null);
        let processedUrl = imageUrl;
        if (imageUrl.includes("image.tmdb.org/t/p/original/")) processedUrl = imageUrl.replace("/original/", "/w300/");
        const img = new Image,
            timeout = setTimeout(() => {
                img.src = "";
                resolve(null);
            }, 5000);
        img.onload = () => {
            clearTimeout(timeout);
            try {
                _colorCtx.drawImage(img, 0, 0, 64, 64);
                const data = _colorCtx.getImageData(0, 0, 64, 64).data;
                let r = 0,
                    g = 0,
                    b = 0,
                    count = 0;
                for (let i = 0; i < data.length; i += 4) {
                    if (data[i + 3] < 200) continue;
                    r += data[i];
                    g += data[i + 1];
                    b += data[i + 2];
                    count++;
                }
                if (!count) return resolve(null);
                r = Math.round(r / count);
                g = Math.round(g / count);
                b = Math.round(b / count);
                const dR = Math.round(r * .6),
                    dG = Math.round(g * .6),
                    dB = Math.round(b * .6);
                resolve({
                    gradient: [`rgb(${dR},${dG},${dB})`, `rgb(${Math.round(dR * .8)},${Math.round(dG * .8)},${Math.round(dB * .8)})`],
                    primary: {
                        r,
                        g,
                        b
                    }
                });
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => {
            clearTimeout(timeout);
            resolve(null);
        };
        img.crossOrigin = "anonymous";
        img.src = processedUrl;
    });
}

enhanceVideoParallax = () => {
    const video = document.getElementById("bgVideo"),
        container = document.querySelector(".video-container"),
        content = document.querySelector(".video-card-content");
    if (!video || !container || !content) return;
    window.addEventListener("scroll", () => {
        const scrolled = window.pageYOffset,
            rate = scrolled * .4,
            opacityRate = 1 - scrolled / 700;
        if (scrolled < 800) {
            video.style.transform = `translate(-50%, calc(-50% + ${rate}px)) scale(${1 + scrolled / 2000})`;
            content.style.transform = `translateY(${scrolled * .15}px)`;
            content.style.opacity = Math.max(opacityRate, 0);
        }
    }, {
        passive: !0
    });
    video.addEventListener("loadeddata", () => {
        video.animate([{
            opacity: 0,
            filter: "blur(20px) brightness(0)"
        }, {
            opacity: 1,
            filter: "blur(0px) brightness(0.8)"
        }], {
            duration: 1200,
            easing: "cubic-bezier(0.4, 0, 0.2, 1)",
            fill: "forwards"
        });
    });
};
document.addEventListener("DOMContentLoaded", enhanceVideoParallax);

function renderTrailerIframe(key) {
    const existing = detailsOverlayBackground.querySelector(".hero-video-background");
    if (existing) {
        existing.src = "";
        existing.remove();
    }
    const iframe = document.createElement("iframe");
    iframe.className = "hero-video-background";
    iframe.src = `https://www.youtube.com/embed/${key}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&loop=1&playlist=${key}&playsinline=1&enablejsapi=1&origin=${window.location.origin}`;
    iframe.frameBorder = "0";
    iframe.setAttribute("allow", "autoplay; encrypted-media; fullscreen");
    iframe.style.opacity = "0";
    iframe.style.transition = "opacity 0.8s ease-in-out";
    detailsOverlayBackground.appendChild(iframe);
    iframe.onload = () => requestAnimationFrame(() => iframe.style.opacity = "1");
}

function refreshOverlayTrailer(key, enabled) {
    if (enabled && key) renderTrailerIframe(key);
    else {
        const iframe = detailsOverlayBackground.querySelector("iframe");
        if (iframe) {
            iframe.src = "";
            iframe.remove();
        }
    }
}
async function openTheatreMode(type, id, title, season, episode, posterPath) {
    if (globalBannedList.length === 0) {
        try {
            globalBannedList = await getBannedData();
        } catch (e) {
            globalBannedList = [];
        }
    }
    const bannedItem = globalBannedList.find(item => String(item.id) === String(id) && item.type === type);
    if (bannedItem) {
        if (window.auth && typeof window.auth.showCustomConfirm === "function") {
            const shouldClose = await window.auth.showCustomConfirm({
                title: "Content Notice",
                message: bannedItem.message || "This title is flagged.",
                okText: "Close",
                cancelText: "Dismiss",
                isDestructive: !1
            });
            if (shouldClose) return;
        }
    }
    if (window.realtime && typeof window.realtime.updatePresenceState === "function") window.realtime.updatePresenceState({
        page: "player",
        watching: title,
        tmdbId: id
    });
    loadContent(type, id, title, season, episode, posterPath);
    const params = new URLSearchParams({
        type: type,
        id: String(id)
    });
    if (type === "tv") {
        params.set("season", String(season ?? 1));
        params.set("episode", String(episode ?? 1));
    }
    window.open(`https://vyla-player.pages.dev/?${params.toString()}`, "_blank");
}

function loadOverlayTrailers(container, videosData) {
    if (!container) return;
    container.innerHTML = "";
    const youtubeTrailers = videosData?.results?.filter(v => v.site === "YouTube" && ["Trailer", "Teaser"].includes(v.type)).sort((a, b) => {
        if (a.type === "Trailer" && b.type !== "Trailer") return -1;
        if (a.type !== "Trailer" && b.type === "Trailer") return 1;
        return 0;
    }) || [];
    if (youtubeTrailers.length > 0) {
        container.classList.remove("hidden");
        const title = document.createElement("h3");
        title.textContent = "Trailers";
        const scrollWrapper = document.createElement("div");
        scrollWrapper.className = "scroller-wrapper trailers-scroll-wrapper";
        const prevBtn = document.createElement("button");
        prevBtn.className = "scroller-arrow prev";
        prevBtn.setAttribute("aria-label", "Previous trailers");
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
        const gridContainer = document.createElement("div");
        gridContainer.id = "overlay-overlay-grid";
        gridContainer.className = "scroller-grid overlay-grid";
        const nextBtn = document.createElement("button");
        nextBtn.className = "scroller-arrow next";
        nextBtn.setAttribute("aria-label", "Next trailers");
        nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
        scrollWrapper.appendChild(prevBtn);
        scrollWrapper.appendChild(gridContainer);
        scrollWrapper.appendChild(nextBtn);
        container.appendChild(title);
        container.appendChild(scrollWrapper);
        youtubeTrailers.forEach(trailer => {
            const trailerCard = document.createElement("div");
            trailerCard.className = "content-card";
            const maxResUrl = `https://img.youtube.com/vi/${trailer.key}/maxresdefault.jpg`,
                hqUrl = `https://img.youtube.com/vi/${trailer.key}/hqdefault.jpg`;
            trailerCard.innerHTML = `<div class="card-link"><div class="card-poster-wrapper"><img class="content-card-poster" src="${maxResUrl}" alt="${escapeHTML(trailer.name)}" onerror="this.onerror=null;this.src='${hqUrl}';"></div><div class="card-info"><h4 class="content-card-title">${escapeHTML(trailer.name)}</h4><p class="content-card-meta">YouTube</p></div></div>`;
            const cardLink = trailerCard.querySelector(".card-link");
            if (cardLink) cardLink.addEventListener("click", e => {
                e.preventDefault();
                e.stopPropagation();
                openTrailerModal(trailer.key);
            });
            gridContainer.appendChild(trailerCard);
        });
        setupGenericScroller(".scroll-wrapper");
    } else container.classList.add("hidden");
}

function renderTrailerSkeleton(container, count = 4) {
    if (!container) return;
    const scrollWrapper = document.createElement("div");
    scrollWrapper.className = "trailers-scroll-wrapper";
    const gridContainer = document.createElement("div");
    gridContainer.id = "overlay-overlay-grid";
    gridContainer.className = "overlay-grid";
    for (let i = 0; i < count; i++) {
        const wrapper = document.createElement("div");
        wrapper.className = "content-card";
        wrapper.innerHTML = '<div class="skeleton-overlay-card"></div><div class="card-info"><div class="skeleton-title-placeholder" style="width: 90%; height: 1rem; margin-bottom: 6px;"></div><div class="skeleton-meta-placeholder" style="width: 40%; height: 0.8rem;"></div></div>';
        gridContainer.appendChild(wrapper);
    }
    scrollWrapper.appendChild(gridContainer);
    container.innerHTML = "<h3>Trailers</h3>";
    container.appendChild(scrollWrapper);
}
async function fetchCustomData(type, id) {
    try {
        const json = type === "movie" ? await getMoviesData() : await getTvShowsData();
        return json ? json.find(item => String(item.id) === String(id)) || null : null;
    } catch (error) {
        return null;
    }
}

function loadOverlayRelated(container, recommendationsData) {
    if (!container) return;
    container.innerHTML = "";
    const items = recommendationsData?.results?.filter(item => item.backdrop_path || item.poster_path).slice(0, 10) || [];
    if (items.length > 0) {
        container.classList.remove("hidden");
        const title = document.createElement("h3");
        title.textContent = "Related";
        const scrollWrapper = document.createElement("div");
        scrollWrapper.className = "scroller-wrapper trailers-scroll-wrapper";
        scrollWrapper.id = "related-scroll-wrapper";
        const prevBtn = document.createElement("button");
        prevBtn.className = "scroller-arrow prev";
        prevBtn.setAttribute("aria-label", "Previous related");
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
        const gridContainer = document.createElement("div");
        gridContainer.id = "overlay-related-grid";
        gridContainer.className = "scroller-grid overlay-grid";
        const nextBtn = document.createElement("button");
        nextBtn.className = "scroller-arrow next";
        nextBtn.setAttribute("aria-label", "Next related");
        nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
        scrollWrapper.appendChild(prevBtn);
        scrollWrapper.appendChild(gridContainer);
        scrollWrapper.appendChild(nextBtn);
        container.appendChild(title);
        container.appendChild(scrollWrapper);
        items.forEach(item => {
            const card = document.createElement("div");
            card.className = "content-card";
            card.dataset.id = item.id;
            card.dataset.type = determineContentType(item);
            const imgUrl = getImagePath(item.backdrop_path || item.poster_path, "l") || LOCAL_SVG_PLACEHOLDER_TRAILER,
                itemTitle = item.title || item.name,
                year = getYear(item.release_date || item.first_air_date);
            card.innerHTML = `<div class="card-link"><div class="card-poster-wrapper"><img class="content-card-poster" src="${imgUrl}" alt="${escapeHTML(itemTitle)}" onerror="this.onerror=null;this.src='${LOCAL_SVG_PLACEHOLDER_TRAILER}';"></div><div class="card-info"><h4 class="content-card-title">${escapeHTML(itemTitle)}</h4><p class="content-card-meta">${year}</p></div></div>`;
            const cardLink = card.querySelector(".card-link");
            if (cardLink) cardLink.addEventListener("click", e => {
                e.preventDefault();
                e.stopPropagation();
                const scrollContainer = detailsOverlay.querySelector(".details-overlay-scroll-container");
                if (scrollContainer) scrollContainer.scrollTo({
                    top: 0,
                    behavior: "instant"
                });
                openDetailsOverlay(item.media_type || determineContentType(item), item.id);
            });
            gridContainer.appendChild(card);
        });
        setupGenericScroller("#related-scroll-wrapper");
    } else container.classList.add("hidden");
}
async function getTrailerKeyForItem(type, id) {
    if (!type || !id) return null;
    try {
        const videosData = await fetchFromTMDB(`/${type}/${id}/videos`);
        if (videosData?.results) {
            const ytVideos = videosData.results.filter(v => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")),
                isPortrait = window.innerHeight > window.innerWidth,
                isShort = name => name.toLowerCase().includes("short") || name.toLowerCase().includes("vertical") || name.toLowerCase().includes("tiktok");
            let selectedTrailer = isPortrait ? ytVideos.find(v => isShort(v.name)) || ytVideos.find(v => v.type === "Trailer") || ytVideos[0] : ytVideos.find(v => !isShort(v.name) && v.type === "Trailer") || ytVideos.find(v => v.type === "Trailer") || ytVideos[0];
            return selectedTrailer?.key || null;
        }
    } catch (error) { }
    return null;
}

function getHeroConfigForPage(pageId) {
    switch (pageId) {
        case "home":
            return {
                pageContext: "home", container: homePageHeroBanner, background: heroBannerBackground, title: heroBannerTitle, overview: heroBannerOverview, playBtn: heroBannerPlayBtn, infoBtn: heroBannerMoreInfoBtn, trailerToggleBtn: heroTrailerToggleBtn, nav: heroCarouselNav, prevBtn: window.heroPrevBtn, nextBtn: window.heroNextBtn
            };
        case "search":
            return {
                pageContext: "search", container: homePageHeroBanner, background: heroBannerBackground, title: heroBannerTitle, overview: heroBannerOverview, playBtn: heroBannerPlayBtn, infoBtn: heroBannerMoreInfoBtn, trailerToggleBtn: heroTrailerToggleBtn, nav: null, prevBtn: null, nextBtn: null
            };
        default:
            return null;
    }
}

initOverviewExpansion = () => {
    document.addEventListener("click", e => {
        if (e.target.id === "__hx" || (e.target.tagName === "LABEL" && e.target.htmlFor === "__hx") || e.target.closest('#__hx, label[for="__hx"]')) return;
        const expandedContainer = document.querySelector(".overview-container.is-expanded");
        if (expandedContainer) {
            const textInner = expandedContainer.querySelector(".overview-text");
            if (textInner) {
                textInner.style.overflowY = "hidden";
                textInner.scrollTo({
                    top: 0,
                    behavior: "smooth"
                });
            }
            const wrapper = expandedContainer.closest(".hero-banner-content") || expandedContainer.closest(".page-hero-content"),
                heroBanner = expandedContainer.closest(".hero-banner") || expandedContainer.closest(".page-hero");
            let carousel = window.homePageCarousel || (typeof homePageCarousel !== "undefined" ? homePageCarousel : null);
            if (!carousel) {
                const hb = document.querySelector(".hero-banner");
                if (hb && hb._carousel) carousel = hb._carousel;
            }
            requestAnimationFrame(() => {
                expandedContainer.classList.remove("is-expanded");
                if (wrapper) wrapper.classList.remove("text-expanded");
                if (heroBanner) heroBanner.classList.remove("text-expanded");
            });
            if (carousel && typeof carousel.resume === "function") carousel.resume();
            if (wrapper && wrapper.closest(".hero-banner")) window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
            setTimeout(() => {
                if (textInner) textInner.style.overflowY = "";
            }, 900);
            return;
        }
        const textEl = e.target.closest(".overview-text");
        if (!textEl) return;
        const container = textEl.closest(".overview-container"),
            wrapper = textEl.closest(".hero-banner-content") || textEl.closest(".page-hero-content"),
            heroBanner = textEl.closest(".hero-banner") || textEl.closest(".page-hero");
        if (!container || !wrapper) return;
        let carousel = window.homePageCarousel || (typeof homePageCarousel !== "undefined" ? homePageCarousel : null);
        if (!carousel) {
            const hb = document.querySelector(".hero-banner");
            if (hb && hb._carousel) carousel = hb._carousel;
        }
        container.classList.add("is-expanded");
        wrapper.classList.add("text-expanded");
        if (heroBanner) heroBanner.classList.add("text-expanded");
        if (carousel && typeof carousel.pause === "function") carousel.pause();
    });
};

originalUpdateHeroDisplay = updateHeroBannerDisplay;

function updateHeroBannerDisplay(heroConfig, displayData) {
    if (!heroConfig || !heroConfig.container || !displayData) return;
    const useTextTitles = window.auth.getSetting("vyla_text_titles", !1),
        posterUrl = getImagePath(displayData.backdrop_path, "l") || getImagePath(displayData.poster_path, "l") || DEFAULT_HERO_IMAGE_PATH,
        trailerEnabled = window.auth.getSetting(STORAGE_KEY_TRAILER_BACKGROUND, !1),
        existingMuteBtn = document.getElementById("heroMuteBtn");
    if (existingMuteBtn) existingMuteBtn.remove();
    if (heroConfig.background) {
        const bgEl = heroConfig.background,
            existingIframe = bgEl.querySelector("iframe.hero-video-background");
        if (existingIframe) {
            if (existingIframe._cleanup) existingIframe._cleanup();
            else {
                existingIframe.src = "";
                existingIframe.remove();
            }
        }
        bgEl.innerHTML = "";
        const lqipUrl = posterUrl.replace("/original/", "/w780/");
        bgEl.style.backgroundImage = `url('${lqipUrl}')`;
        const hqImg = new Image;
        hqImg.onload = () => {
            bgEl.style.backgroundImage = `url('${posterUrl}')`;
        };
        hqImg.src = posterUrl;
        bgEl.style.opacity = "1";
        const img = new Image;
        img.onload = () => {
            setTimeout(() => bgEl.classList.remove("hero-loading"), 800);
            const navSearchContainer = document.getElementById("navSearchContainer");
            if (navSearchContainer) {
                navSearchContainer.style.opacity = "1";
                navSearchContainer.style.visibility = "visible";
                navSearchContainer.style.pointerEvents = "auto";
            }
        };
        img.src = posterUrl;
        bgEl.classList.add("hero-loading");
        bgEl.dataset.muted = "true";
        bgEl.style.cursor = "default";
        bgEl.onclick = null;
        const posterImg = document.getElementById("heroPosterImage"),
            posterCont = document.getElementById("heroPosterContainer");
        if (posterImg && posterCont) {
            if (displayData.poster_path) {
                posterImg.src = getImagePath(displayData.poster_path, "s");
                posterImg.classList.remove("hidden");
                posterCont.classList.remove("loading-state");
            } else {
                posterImg.classList.add("hidden");
                posterCont.classList.add("loading-state");
            }
        }
        if (trailerEnabled && displayData.hero_trailer_key) {
            const iframe = document.createElement("iframe");
            iframe.className = "hero-video-background";
            iframe.src = `https://www.youtube.com/embed/${displayData.hero_trailer_key}?autoplay=1&mute=1&controls=0&modestbranding=1&rel=0&loop=1&playlist=${displayData.hero_trailer_key}&playsinline=1&start=6&vq=hd1080&enablejsapi=1&origin=${window.location.origin}`;
            iframe.frameBorder = "0";
            iframe.setAttribute("allow", "autoplay; encrypted-media; fullscreen; picture-in-picture");
            Object.assign(iframe.style, {
                position: "absolute",
                top: "50%",
                left: "50%",
                transform: "translate(-50%, -50%)",
                width: "500vw",
                height: "200vh",
                pointerEvents: "none",
                opacity: "0",
                transition: "opacity 0.8s ease-in-out"
            });
            if (heroConfig.overview) {
                const textEl = heroConfig.overview.querySelector(".overview-text");
                if (textEl) textEl.classList.remove("is-expanded");
            }
            iframe.onload = () => setTimeout(() => {
                iframe.style.opacity = "1";
                bgEl.style.cursor = "pointer";
            }, 500);
            iframe._cleanup = () => {
                iframe.src = "";
                iframe.remove();
                bgEl.style.cursor = "default";
                bgEl.onclick = null;
            };
            bgEl.appendChild(iframe);
            bgEl.onclick = e => {
                if (e.target !== bgEl && !bgEl.contains(e.target)) return;
                const isMuted = bgEl.dataset.muted === "true";
                if (iframe && iframe.contentWindow) {
                    iframe.contentWindow.postMessage(JSON.stringify({
                        event: "command",
                        func: isMuted ? "unMute" : "mute",
                        args: []
                    }), "*");
                    bgEl.dataset.muted = isMuted ? "false" : "true";
                }
            };
        }
    }
    if (heroConfig.trailerToggleBtn) {
        heroConfig.trailerToggleBtn.classList.toggle("active", trailerEnabled);
        heroConfig.trailerToggleBtn.disabled = !displayData.hero_trailer_key;
        heroConfig.trailerToggleBtn.classList.toggle("hidden", !displayData.hero_trailer_key);
    }
    if (heroConfig.playBtn) {
        if (displayData.id) {
            heroConfig.playBtn.classList.remove("hidden");
            heroConfig.playBtn.onclick = e => {
                e.stopPropagation();
                openTheatreMode(displayData.type || "movie", displayData.id, displayData.title, null, null, displayData.poster_path);
            };
        } else heroConfig.playBtn.classList.add("hidden");
    }
    if (heroConfig.infoBtn) {
        if (displayData.id) {
            heroConfig.infoBtn.classList.remove("hidden");
            heroConfig.infoBtn.onclick = e => {
                e.stopPropagation();
                openDetailsOverlay(displayData.type || "movie", displayData.id);
            };
        } else heroConfig.infoBtn.classList.add("hidden");
    }
    setTimeout(() => {
        if (heroConfig.title) {
            heroConfig.title.innerHTML = "";
            if (!useTextTitles && displayData.logo_object?.file_path) {
                heroConfig.title.classList.remove("text-title");
                const imgTitle = document.createElement("img");
                imgTitle.src = getImagePath(displayData.logo_object.file_path, "o");
                imgTitle.alt = displayData.title;
                imgTitle.classList.add("hero-image-title");
                if (displayData.logo_object.aspect_ratio) imgTitle.style.aspectRatio = displayData.logo_object.aspect_ratio;
                heroConfig.title.appendChild(imgTitle);
            } else {
                heroConfig.title.classList.add("text-title");
                heroConfig.title.textContent = displayData.title || "";
            }
            heroConfig.title.classList.remove("loading-state");
            heroConfig.title.style.opacity = 1;
        }
        if (heroConfig.overview) {
            heroConfig.overview.innerHTML = "";
            const overviewContainer = document.createElement("div");
            overviewContainer.className = "overview-container";
            const textElement = document.createElement("p");
            textElement.className = "overview-text";
            textElement.textContent = displayData.overview || "";
            overviewContainer.appendChild(textElement);
            heroConfig.overview.appendChild(overviewContainer);
            heroConfig.overview.classList.remove("loading-state");
            heroConfig.overview.style.opacity = 1;
        }
    }, 250);
}
document.addEventListener("DOMContentLoaded", initOverviewExpansion);

function renderHistoryRow() {
    const hideHistory = window.auth ? window.auth.getSetting("vyla_hide_continue_watching", !1) : !1;
    if (!historyGrid || !clearHistoryBtn || !historySection || !auth.currentUser || hideHistory) {
        if (historySection) historySection.classList.add("hidden");
        return;
    }
    const watchProgress = auth.currentUser.watchProgress || {},
        progressEntries = Object.values(watchProgress);
    if (progressEntries.length === 0) {
        historySection.classList.add("hidden");
        return;
    }
    historySection.classList.remove("hidden");
    const sortedProgressEntries = progressEntries.sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0));
    renderContentGrid(historyGrid, sortedProgressEntries, "");
    historyGrid.querySelectorAll(".content-card").forEach(card => {
        const itemId = card.dataset.id;
        if (!itemId) return;
        const removeBtn = document.createElement("button");
        removeBtn.className = "history-card-action action-btn";
        removeBtn.setAttribute("aria-label", "Remove from history");
        removeBtn.innerHTML = '<i class="fas fa-trash"></i>';
        removeBtn.addEventListener("click", e => {
            e.stopPropagation();
            removeHistoryItem(itemId);
        });
        const posterWrapper = card.querySelector(".card-poster-wrapper");
        if (posterWrapper) posterWrapper.appendChild(removeBtn);
        else card.appendChild(removeBtn);
    });
    clearHistoryBtn.style.display = "inline-flex";
}

function renderWatchLaterRow() {
    if (!watchLaterGrid || !watchLaterSection || !auth.currentUser) return;
    const watchLaterList = auth.currentUser.watchLater || [];
    if (watchLaterList.length === 0) {
        watchLaterSection.classList.add("hidden");
        return;
    }
    watchLaterSection.classList.remove("hidden");
    const sortedList = [...watchLaterList].sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0));
    renderContentGrid(watchLaterGrid, sortedList, "");
}
async function removeHistoryItem(itemId) {
    if (!auth.currentUser || !auth.currentUser.watchProgress || !auth.currentUser.watchProgress[itemId]) return;
    const itemTitle = auth.currentUser.watchProgress[itemId].title;
    delete auth.currentUser.watchProgress[itemId];
    await auth.syncWatchProgress();
    renderHistoryRow();
    showNotification(`"${itemTitle}" removed from your history.`, "remove");
}

function renderFavoritesRow() {
    if (!favoritesGrid || !favoritesSection || !auth.currentUser) return;
    const favoritesList = auth.currentUser.favorites || [];
    if (favoritesList.length === 0) {
        favoritesSection.classList.add("hidden");
        return;
    }
    favoritesSection.classList.remove("hidden");
    const sortedList = [...favoritesList].sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0));
    renderContentGrid(favoritesGrid, sortedList, "");
}
async function loadDefaultSearchHero(query = null, firstItem = null) {
    const config = getHeroConfigForPage("search");
    if (!config || !config.container) return;
    let defaultData;
    if (firstItem && firstItem.id && (firstItem.media_type === "movie" || firstItem.media_type === "tv")) {
        const logoObject = await getLogoPathForItem(firstItem.media_type, firstItem.id),
            trailerKey = await getTrailerKeyForItem(firstItem.media_type, firstItem.id);
        defaultData = {
            id: firstItem.id,
            type: firstItem.media_type,
            title: firstItem.title || firstItem.name,
            overview: firstItem.overview || "No overview for this item.",
            backdrop_path: firstItem.backdrop_path,
            poster_path: firstItem.poster_path,
            logo_object: logoObject,
            hero_trailer_key: trailerKey
        };
    } else defaultData = {
        title: query ? `Search Results for "${query}"` : "Search Vyla",
        overview: query ? "Finding the best matches for you..." : "Discover your next favorite movie or TV show.",
        backdrop_path_full: DEFAULT_HERO_IMAGE_PATH,
        id: null,
        type: null,
        logo_object: null,
        hero_trailer_key: null
    };
    config.defaultHeroDisplayData = defaultData;
    updateHeroBannerDisplay(config, config.defaultHeroDisplayData);
    if (config.container) config.container.style.display = "flex";
}

function setupFeedbackSurvey() {
    const feedbackManager = new OverlayManager({
        overlayId: "feedback-survey-overlay",
        triggerBtnId: "settings-feedback-btn",
        onOpen: manager => {
            if (window.settingsManager && window.settingsManager.overlay.classList.contains("active")) window.settingsManager.close();
        },
        customInit: manager => {
            const overlay = manager.overlay,
                form = document.getElementById("feedback-survey-form"),
                submitBtn = document.getElementById("feedback-submit-btn");
            const handleSubmit = async event => {
                event.preventDefault();
                submitBtn.disabled = !0;
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
                try {
                    const formData = new FormData(form),
                        feedbackData = Object.fromEntries(formData.entries());
                    try {
                        const supabase = await window.getSupabaseClient();
                        if (supabase && window.auth.currentUser && !window.auth.isGuest()) {
                            await supabase.from("feedback").insert([{
                                user_id: window.auth.currentUser.id,
                                message: feedbackData.message,
                                category: feedbackData.category,
                                email: feedbackData.email,
                                created_at: new Date().toISOString()
                            }]).catch(err => {
                                localStorage.setItem("pending_feedback", JSON.stringify(feedbackData));
                            });
                        } else localStorage.setItem("pending_feedback", JSON.stringify(feedbackData));
                    } catch (e) {
                        localStorage.setItem("pending_feedback", JSON.stringify(feedbackData));
                    }
                    await window.auth.updateSetting("feedback_submitted", !0);
                    manager.close();
                    showNotification("Feedback received!", "success");
                } catch (e) {
                    showNotification("Submission failed.", "error");
                } finally {
                    submitBtn.disabled = !1;
                    submitBtn.textContent = "Submit Feedback";
                }
            };
            if (form) form.addEventListener("submit", handleSubmit);
            setupOverlayScrollFade(overlay);
        }
    });
    feedbackManager.init();
    return feedbackManager;
}
async function applySavedHeroBackground() {
    if (document.body.dataset.pageContext === "home") return;
    try {
        const bg = document.querySelector(".hero-banner-background");
        if (!bg) return;
        const showNavSearchContainer = () => {
            const navSearchContainer = document.getElementById("navSearchContainer");
            if (navSearchContainer) {
                navSearchContainer.style.opacity = "1";
                navSearchContainer.style.visibility = "visible";
                navSearchContainer.style.pointerEvents = "auto";
            }
        };
        if (window.VylaInitialState && window.VylaInitialState.hero_background_url) {
            const img = new Image;
            img.onload = showNavSearchContainer;
            img.src = window.VylaInitialState.hero_background_url;
            bg.style.backgroundImage = `url('${window.VylaInitialState.hero_background_url}')`;
            return;
        }
        const {
            data
        } = await window.auth.supabase.from("site_config").select("value").eq("key", "hero_background_url").single();
        if (data && data.value) {
            const img = new Image;
            img.onload = showNavSearchContainer;
            img.src = data.value;
            bg.style.backgroundImage = `url('${data.value}')`;
        } else showNavSearchContainer();
    } catch (e) { }
}
async function applySavedSupportBackground() {
    try {
        const supportImage = document.getElementById("support-image");
        if (!supportImage) return;
        if (window.VylaInitialState && window.VylaInitialState.support_background_url) {
            supportImage.src = window.VylaInitialState.support_background_url;
            return;
        }
        if (!window.auth || !window.auth.supabase) {
            setTimeout(applySavedSupportBackground, 500);
            return;
        }
        const {
            data
        } = await window.auth.supabase.from("site_config").select("value").eq("key", "support_background_url").single();
        if (data && data.value) supportImage.src = data.value;
    } catch (e) { }
}
window.handleSettingChange = (key, value) => {
    if (window.auth) {
        window.auth.updateSetting(key, value);
        if (typeof applyUserSettings === "function") applyUserSettings();
        if (key === "vylaTrailerBackground") {
            if (homePageCarousel && !document.body.classList.contains("minimal-mode-active")) homePageCarousel.renderSlide(homePageCarousel.currentIndex, !0);
            if (detailsOverlay && detailsOverlay.classList.contains("active")) {
                const type = detailsOverlay.dataset.type,
                    id = detailsOverlay.dataset.id;
                if (type && id) {
                    try {
                        const cachedItem = sessionStorage.getItem(`vyla_cache_detail_${type}_${id}`);
                        if (cachedItem) {
                            const {
                                data
                            } = JSON.parse(cachedItem);
                            if (data) updateOverlayHeader(data, type);
                        }
                    } catch (e) { }
                }
            }
        }
        if (key === "vyla_carousel_enabled") {
            const carouselToggle = document.getElementById("setting-carousel-toggle");
            if (carouselToggle) carouselToggle.checked = value;
            const heroBannerBackground = document.querySelector(".hero-banner-background"),
                pageHeroBackground = document.querySelector(".page-hero-background");
            if (value) {
                if (heroBannerBackground) heroBannerBackground.style.display = "";
                if (pageHeroBackground) pageHeroBackground.style.display = "";
                document.body.classList.remove("minimal-mode-active");
            } else {
                if (heroBannerBackground) heroBannerBackground.style.display = "none";
                if (pageHeroBackground) pageHeroBackground.style.display = "none";
                document.body.classList.add("minimal-mode-active");
                document.body.style.removeProperty("--current-body-bg");
                document.body.style.backgroundColor = "rgb(var(--background-color-page))";
            }
            if (homePageCarousel) {
                if (value) {
                    homePageCarousel.resume();
                    homePageCarousel.renderSlide(homePageCarousel.currentIndex);
                } else homePageCarousel.pause();
            }
            const minimalContainer = document.getElementById("minimal-hero-container"),
                carouselContent = document.querySelector(".hero-banner-content"),
                heroNav = document.getElementById("heroCarouselNav");
            if (minimalContainer) {
                if (!value) {
                    if (homePageCarousel) {
                        homePageCarousel.setLoadingState(!1);
                        if (typeof homePageCarousel.destroy === "function") homePageCarousel.destroy();
                        homePageCarousel = null;
                    }
                    minimalContainer.classList.remove("hidden");
                    minimalContainer.classList.add("active");
                    loadMinimalHero();
                    if (carouselContent) carouselContent.classList.add("hidden");
                    if (heroNav) heroNav.classList.add("hidden");
                    const navContainer = document.querySelector(".nav-search-container");
                    if (navContainer) navContainer.classList.remove("carousel-hidden");
                } else {
                    minimalContainer.classList.add("hidden");
                    minimalContainer.classList.remove("active");
                    cleanupParticles();
                    if (carouselContent) carouselContent.classList.remove("hidden");
                    if (heroNav) heroNav.classList.remove("hidden");
                    const navContainer = document.querySelector(".nav-search-container");
                    if (navContainer) navContainer.classList.remove("carousel-hidden");
                    if (document.body.dataset.pageContext === "home" && !homePageCarousel) {
                        const homeConfig = getHeroConfigForPage("home");
                        if (homeConfig && homeConfig.container) {
                            homePageCarousel = new Carousel(homeConfig);
                            homePageCarousel.init("movie");
                        }
                    }
                }
            }
            if (document.body.dataset.pageContext === "home") setTimeout(() => setupHeroSearchLogic(), 100);
        }
        if (key === "vyla_show_home_feeds" || key === "vyla_hide_continue_watching")
            if (typeof loadHomePageContent === "function") loadHomePageContent();
        if (key === "vyla_dynamic_coloring") {
            if (!value) {
                document.body.style.removeProperty("--current-body-bg");
                const pane = document.querySelector(".details-overlay-pane");
                if (pane) {
                    pane.classList.remove("has-dynamic-bg", "has-dynamic-gradient");
                    pane.parentElement?.style.removeProperty("--dynamic-overlay-bg-rgb");
                    pane.parentElement?.style.removeProperty("--dynamic-overlay-gradient");
                }
            } else {
                if (homePageCarousel) homePageCarousel.renderSlide(homePageCarousel.currentIndex);
                if (detailsOverlay && detailsOverlay.classList.contains("active")) {
                    const type = detailsOverlay.dataset.type,
                        id = detailsOverlay.dataset.id;
                    if (type && id) {
                        try {
                            const cachedItem = sessionStorage.getItem(`vyla_cache_detail_${type}_${id}`);
                            if (cachedItem) {
                                const {
                                    data
                                } = JSON.parse(cachedItem);
                                if (data) updateOverlayHeader(data, type);
                            }
                        } catch (e) { }
                    }
                }
            }
        }
    }
};
let featuredCollectionLoaded = !1,
    featuredCollectionLoading = !1;
async function loadFeaturedCollection() {
    if (featuredCollectionLoaded || featuredCollectionLoading) return;
    featuredCollectionLoading = !0;
    const skeletonElement = document.getElementById("featured-collection-skeleton"),
        contentElement = document.getElementById("featured-collection-content"),
        titleElement = document.getElementById("featured-collection-title"),
        descriptionElement = document.getElementById("featured-collection-description"),
        linkElement = document.getElementById("featured-collection-link");
    if (!skeletonElement || !contentElement || !titleElement || !descriptionElement || !linkElement) {
        featuredCollectionLoading = !1;
        return;
    }
    skeletonElement.style.display = "flex";
    contentElement.style.display = "none";
    const mainScroller = document.getElementById("background-scroller-main");
    if (mainScroller) {
        mainScroller.innerHTML = "";
        mainScroller.classList.remove("animations-active");
        const isMobile = window.innerWidth <= 768,
            numRows = isMobile ? 6 : 8,
            imagesPerRow = isMobile ? 30 : 25,
            frag = document.createDocumentFragment();
        for (let i = 1; i <= numRows; i++) {
            const row = document.createElement("div");
            row.className = `scroller-row scroller-row-${i}`;
            for (let j = 0; j < imagesPerRow; j++) {
                const skeleton = document.createElement("div");
                skeleton.className = "skeleton-card";
                skeleton.style.flexShrink = "0";
                row.appendChild(skeleton);
            }
            frag.appendChild(row);
        }
        mainScroller.appendChild(frag);
        mainScroller.classList.add("animations-active");
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
    const randomIndex = Math.floor(Math.random() * CURATED_COLLECTIONS.length),
        selectedCollection = CURATED_COLLECTIONS[randomIndex];
    titleElement.textContent = selectedCollection.name;
    descriptionElement.textContent = selectedCollection.description;
    const slug = selectedCollection.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    linkElement.href = `/collection/${selectedCollection.type}/${selectedCollection.id}/${slug}`;
    linkElement.innerHTML = `Explore ${selectedCollection.name} <i class="fas fa-arrow-right"></i>`;
    linkElement.addEventListener("click", e => {
        e.preventDefault();
        loadPageContent("view-all", {
            collectionType: selectedCollection.type,
            genreId: selectedCollection.id,
            title: selectedCollection.name
        });
    });
    try {
        const fetchPromises = [1, 2, 3].map(page => fetchFromTMDB(`/discover/${selectedCollection.type}`, {
            with_genres: selectedCollection.id,
            sort_by: "popularity.desc",
            "vote_count.gte": 100,
            page: page
        })),
            allData = await Promise.all(fetchPromises);
        let allItems = [];
        allData.forEach(data => {
            if (data?.results) allItems.push(...data.results);
        });
        if (allItems.length > 0 && mainScroller) {
            mainScroller.innerHTML = "";
            mainScroller.classList.remove("animations-active");
            let uniquePosters = Array.from(new Set(allItems.map(item => item.poster_path).filter(Boolean)));
            for (let i = uniquePosters.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [uniquePosters[i], uniquePosters[j]] = [uniquePosters[j], uniquePosters[i]];
            }
            const isMobile = window.innerWidth <= 768,
                numRows = isMobile ? 6 : 8,
                imagesPerRow = isMobile ? 30 : 25,
                frag = document.createDocumentFragment();
            for (let i = 1; i <= numRows; i++) {
                const row = document.createElement("div");
                row.className = `scroller-row scroller-row-${i}`;
                const innerFrag = document.createDocumentFragment();
                for (let j = 0; j < imagesPerRow; j++) {
                    const posterPath = uniquePosters[(i * imagesPerRow + j) % uniquePosters.length];
                    if (posterPath) {
                        const img = document.createElement("img");
                        img.src = getImagePath(posterPath, "s");
                        img.alt = "";
                        img.setAttribute("aria-hidden", "true");
                        innerFrag.appendChild(img);
                    }
                }
                const originalImages = Array.from(innerFrag.children);
                row.appendChild(innerFrag);
                originalImages.forEach(img => row.appendChild(img.cloneNode(!0)));
                frag.appendChild(row);
            }
            mainScroller.appendChild(frag);
            requestAnimationFrame(() => mainScroller.classList.add("animations-active"));
        }
        const collectionData = allData[0];
        if (collectionData && collectionData.results) {
            const wrapperElement = document.getElementById("featured-collection-wrapper"),
                gridTitleElement = document.getElementById("featured-collection-grid-title"),
                gridLinkElement = document.getElementById("featured-collection-grid-link"),
                gridElement = document.getElementById("featured-collection-grid");
            if (wrapperElement && gridTitleElement && gridLinkElement && gridElement) {
                gridTitleElement.textContent = selectedCollection.name;
                gridLinkElement.href = `/collection/${selectedCollection.type}/${selectedCollection.id}/${slug}`;
                gridLinkElement.setAttribute("data-endpoint", `/discover/${selectedCollection.type}`);
                gridLinkElement.setAttribute("data-title", selectedCollection.name);
                gridLinkElement.setAttribute("data-params", JSON.stringify({
                    with_genres: selectedCollection.id,
                    sort_by: "popularity.desc",
                    "vote_count.gte": 100
                }));
                const validResults = collectionData.results.filter(item => item.media_type !== "person" && (item.poster_path || item.backdrop_path)).slice(0, 15).map(item => ({
                    ...item,
                    media_type: selectedCollection.type
                }));
                renderSkeletonGrid(gridElement, 15);
                setTimeout(() => {
                    gridElement.innerHTML = "";
                    renderContentGrid(gridElement, validResults, "No items found in this collection.");
                    setupContentRowScrollers();
                }, 500);
                wrapperElement.style.display = "block";
            }
        }
    } catch (error) {
        featuredCollectionLoading = !1;
        return;
    }
    skeletonElement.style.display = "none";
    contentElement.style.display = "block";
    contentElement.style.opacity = "0";
    requestAnimationFrame(() => {
        contentElement.style.transition = "opacity 0.6s ease-in-out";
        contentElement.style.opacity = "1";
    });
    featuredCollectionLoaded = !0;
    featuredCollectionLoading = !1;
}
document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".iframe-wrapper.skeleton-loading").forEach(wrapper => {
        const iframe = wrapper.querySelector("iframe");
        if (iframe) {
            iframe.addEventListener("load", () => wrapper.classList.remove("skeleton-loading"));
            iframe.addEventListener("error", () => {
                wrapper.classList.remove("skeleton-loading");
                const content = wrapper.querySelector(".iframe-content");
                if (content) content.innerHTML = '<p style="text-align: center; color: var(--secondary-text-color);">Failed to load content</p>';
            });
            setTimeout(() => {
                if (wrapper.classList.contains("skeleton-loading")) wrapper.classList.remove("skeleton-loading");
            }, 5000);
        }
    });
    const loginModalOverlay = document.getElementById("login-modal-overlay");
    if (loginModalOverlay) {
        const loginSignupBtnMobile = document.getElementById("login-signup-btn-mobile"),
            backdrop = loginModalOverlay.querySelector(".login-modal-backdrop"),
            closeBtn = loginModalOverlay.querySelector(".login-modal-close-btn"),
            pane = loginModalOverlay.querySelector(".login-modal-pane"),
            authTabsContainer = loginModalOverlay.querySelector(".auth-tabs"),
            loginForm = loginModalOverlay.querySelector("#login-form"),
            authPrompt = loginModalOverlay.querySelector("#auth-prompt"),
            authActionButton = loginModalOverlay.querySelector("#auth-action-btn"),
            termsCheckbox = loginModalOverlay.querySelector("#terms-checkbox"),
            confirmPasswordContainer = loginModalOverlay.querySelector("#confirm-password-container"),
            termsContainer = loginModalOverlay.querySelector("#terms-container"),
            hamburger = document.getElementById("hamburgerBtn"),
            navButtons = document.querySelectorAll(".nav-icon-button");
        const setLoadingState = loading => {
            if (hamburger) hamburger.classList.toggle("skeleton-loading", loading);
            navButtons.forEach(btn => btn.classList.toggle("skeleton-loading", loading));
            const navbarBrand = document.getElementById("navbarBrandAndBack");
            if (navbarBrand) navbarBrand.classList.toggle("skeleton-loading", loading);
            const heroPrevBtn = document.getElementById("heroPrevBtn"),
                heroNextBtn = document.getElementById("heroNextBtn");
            if (heroPrevBtn) heroPrevBtn.classList.toggle("skeleton-loading", loading);
            if (heroNextBtn) heroNextBtn.classList.toggle("skeleton-loading", loading);
        };
        setLoadingState(!0);
        window.addEventListener("vyla-auth-ready", () => setTimeout(() => setLoadingState(!1), 500));
        const openLoginModal = () => {
            lockScroll();
            loginModalOverlay.classList.add("active");
            document.documentElement.classList.add("overlay-open");
            document.body.classList.add("overlay-open");
            const scroller = document.getElementById("background-scroller-modal");
            if (scroller) populateLoginBackground(scroller);
        };
        const closeLoginModal = () => {
            loginModalOverlay.classList.remove("active");
            document.documentElement.classList.remove("overlay-open");
            document.body.classList.remove("overlay-open");
            unlockScroll();
        };
        window.auth.showLoginModal = openLoginModal;
        window.auth.hideLoginModal = closeLoginModal;
        if (loginSignupBtnMobile) loginSignupBtnMobile.addEventListener("click", openLoginModal);
        if (backdrop) backdrop.addEventListener("click", closeLoginModal);
        if (closeBtn) closeBtn.addEventListener("click", closeLoginModal);
        applySavedHeroBackground();
        applySavedSupportBackground();
        if (authTabsContainer) {
            const turnstileSiteKey = ["localhost", "127.0.0.1"].includes(window.location.hostname) ? "1x00000000000000000000AA" : "0x4AAAAAACv77oLTzz5DWA8E";
            let turnstileWidgetId = null;

            function updateAuthButtonState() {
                authActionButton.disabled = loginForm.dataset.mode === "signup" && !termsCheckbox.checked;
            }

            function switchAuthTab(mode) {
                const isLogin = mode === "login",
                    slider = authTabsContainer.querySelector(".auth-tab-slider");
                if (slider) slider.style.transform = isLogin ? "translateX(0%)" : "translateX(100%)";
                authTabsContainer.querySelectorAll(".tab-button").forEach(btn => btn.classList.toggle("active", btn.dataset.tab === mode));
                loginForm.dataset.mode = mode;
                authPrompt.textContent = isLogin ? "Sign in to your account to continue." : "Create a new account to get started.";
                authActionButton.textContent = isLogin ? "Login" : "Sign Up";
                confirmPasswordContainer.classList.toggle("visible", !isLogin);
                const usernameInput = loginForm.querySelector("#username-input");
                if (usernameInput) {
                    usernameInput.placeholder = "Username";
                    usernameInput.type = "text";
                }
                termsContainer.classList.toggle("visible", !isLogin);
                if (termsCheckbox) termsCheckbox.checked = isLogin;
                updateAuthButtonState();
                const turnstileContainer = document.getElementById("turnstile-widget-container");
                if (!isLogin && typeof turnstile !== "undefined" && turnstileContainer) {
                    if (!turnstileWidgetId) {
                        turnstileContainer.innerHTML = "";
                        turnstileContainer.classList.add("visible");
                        const tryRender = (attempts = 0) => {
                            const tc = document.getElementById("turnstile-widget-container");
                            if (!tc || typeof turnstile === "undefined") {
                                if (attempts < 10) setTimeout(() => tryRender(attempts + 1), 300);
                                return;
                            }
                            try {
                                tc.innerHTML = "";
                                turnstileWidgetId = turnstile.render(tc, {
                                    sitekey: turnstileSiteKey,
                                    theme: "dark",
                                    size: "normal",
                                    callback: token => {
                                        window.auth.turnstileToken = token;
                                    },
                                    "error-callback": error => {
                                        if (String(error) === "400020") {
                                            setTimeout(() => {
                                                try {
                                                    if (turnstileWidgetId) turnstile.remove(turnstileWidgetId);
                                                    tc.innerHTML = "";
                                                    turnstileWidgetId = turnstile.render(tc, {
                                                        sitekey: turnstileSiteKey,
                                                        theme: "dark",
                                                        size: "flexible",
                                                        callback: token => window.auth.turnstileToken = token
                                                    });
                                                    window.auth.turnstileWidgetId = turnstileWidgetId;
                                                } catch (e) {
                                                    tc.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--secondary-text-color); font-size: 0.9rem;">Captcha temporarily unavailable. Please try refreshing or contact support.</div>';
                                                }
                                            }, 500);
                                        } else if (String(error) === "110200")
                                            if (typeof showNotification === "function") showNotification("Captcha domain not authorized.", "error");
                                    }
                                });
                                window.auth.turnstileWidgetId = turnstileWidgetId;
                            } catch (e) {
                                tc.innerHTML = '<div style="padding: 20px; text-align: center; color: var(--secondary-text-color); font-size: 0.9rem;">Captcha failed to load. Please refresh the page.</div>';
                            }
                        };
                        setTimeout(() => tryRender(), 300);
                    }
                } else if (isLogin && turnstileWidgetId) {
                    try {
                        turnstile.remove(turnstileWidgetId);
                    } catch (e) { }
                    turnstileWidgetId = null;
                    window.auth.turnstileWidgetId = null;
                    if (turnstileContainer) {
                        turnstileContainer.innerHTML = "";
                        turnstileContainer.classList.remove("visible");
                    }
                }
            }
            switchAuthTab("login");
            authTabsContainer.addEventListener("click", e => {
                const tabButton = e.target.closest(".tab-button");
                if (tabButton && !tabButton.classList.contains("active")) switchAuthTab(tabButton.dataset.tab);
            });
            if (termsCheckbox) termsCheckbox.addEventListener("change", updateAuthButtonState);
            if (authActionButton) {
                authActionButton.addEventListener("click", async () => {
                    const mode = loginForm.dataset.mode,
                        username = loginForm.querySelector("#username-input").value.trim(),
                        password = loginForm.querySelector("#password-input").value;
                    authActionButton.disabled = !0;
                    authActionButton.textContent = "Processing...";
                    try {
                        if (!username || !password) throw new Error("Username and password cannot be empty.");
                        if (mode === "login") await window.auth.login(username, password);
                        else if (mode === "signup") {
                            if (!termsCheckbox.checked) throw new Error("You must agree to the Terms of Service and Privacy Policy.");
                            const confirmPassword = loginForm.querySelector("#confirm-password-input").value;
                            if (!confirmPassword) throw new Error("Please confirm your password.");
                            if (password !== confirmPassword) throw new Error("Passwords do not match.");
                            await window.auth.signup(username, password);
                        }
                    } catch (error) {
                        showNotification(error.message, "error");
                    } finally {
                        if (!window.auth.currentUser || window.auth.isGuest()) {
                            updateAuthButtonState();
                            authActionButton.textContent = loginForm.dataset.mode === "login" ? "Login" : "Sign Up";
                        }
                    }
                });
            }
        }
        setupFeedbackSurvey();
        if (pane && isMobileDevice()) {
            enableMobileSwipeToClose(pane, closeLoginModal, {
                dragHandleSelector: ".login-modal-pane-dragger",
                disableExpand: !0
            });
            loginModalOverlay.addEventListener("transitionend", () => {
                if (!loginModalOverlay.classList.contains("active")) {
                    pane.style.transition = "";
                    pane.style.transform = "";
                }
            });
        }
    }
    if ("ontouchstart" in window) setTimeout(() => document.body.style.overflow = "auto", 100);
    document.addEventListener("touchmove", e => {
        const overlay = e.target.closest(".details-overlay, .login-modal-overlay");
        if (overlay) {
            const isScrollable = e.target.closest(".details-overlay-scroll-container, .login-form-container"),
                isRange = e.target.tagName === "INPUT" && e.target.type === "range";
            if (!isScrollable && !isRange) e.preventDefault();
        }
    }, {
        passive: !1
    });
    loadFeaturedCollection();
});
async function loadStaffPicks(gridElement, message, limit) {
    try {
        const res = await fetch("/entertainment/staff.json"),
            staffPicks = await res.json(),
            items = [];
        for (const pick of staffPicks.slice(0, limit)) {
            const data = await fetchFromTMDB(`/${pick.type}/${pick.id}`);
            if (data) {
                data.type = pick.type;
                items.push(data);
            }
        }
        const validResults = items.filter(item => item.poster_path || item.backdrop_path);
        renderContentGrid(gridElement, validResults, message);
        setupContentRowScrollers();
    } catch (error) {
        gridElement.innerHTML = "";
    }
}
async function loadPersonalizedRecommendations() {
    const showFeeds = window.auth ? window.auth.getSetting("vyla_show_home_feeds", !0) : !0;
    if (!showFeeds || !personalizedRecommendationsSection || !personalizedRecommendationsGrid || !auth.currentUser) {
        if (personalizedRecommendationsSection) personalizedRecommendationsSection.style.display = "none";
        return;
    }
    const favoriteEntries = auth.currentUser.favorites || [];
    if (favoriteEntries.length < 1) {
        personalizedRecommendationsSection.style.display = "none";
        return;
    }
    personalizedRecommendationsSection.style.display = "block";
    renderSkeletonGrid(personalizedRecommendationsGrid, 10);
    const recentFavorites = [...favoriteEntries].sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0)).slice(0, 3);
    let recommendations = [];
    try {
        for (const item of recentFavorites) {
            const data = await fetchFromTMDB(`/${item.type}/${item.id}/recommendations`, {
                page: 1
            });
            if (data && data.results) recommendations.push(...data.results);
        }
    } catch (error) {
        personalizedRecommendationsSection.style.display = "none";
        return;
    }
    const seenIds = new Set,
        historyIds = new Set(Object.values(auth.currentUser.watchProgress || {}).map(h => `${h.id}-${h.type}`)),
        favoriteIds = new Set((auth.currentUser.favorites || []).map(f => `${f.id}-${f.type}`)),
        watchLaterIds = new Set((auth.currentUser.watchLater || []).map(wl => `${wl.id}-${wl.type}`));
    const filteredRecommendations = recommendations.filter(rec => {
        const recType = determineContentType(rec),
            recKey = `${rec.id}-${recType}`;
        if (!rec.id || !rec.poster_path || seenIds.has(recKey) || historyIds.has(recKey) || favoriteIds.has(recKey) || watchLaterIds.has(recKey)) return !1;
        seenIds.add(recKey);
        return !0;
    }).sort((a, b) => b.popularity - a.popularity).slice(0, 30);
    if (filteredRecommendations.length > 0) renderContentGrid(personalizedRecommendationsGrid, filteredRecommendations, "No new recommendations for you right now.");
    else personalizedRecommendationsSection.style.display = "none";
}
async function loadHomePageContent() {
    const showFeeds = window.auth ? window.auth.getSetting("vyla_show_home_feeds", !0) : !0;
    if (showFeeds) document.body.style.removeProperty("--current-body-bg-override");
    else document.body.style.setProperty("--current-body-bg-override", getComputedStyle(document.documentElement).getPropertyValue("--background-color-page").trim());
    const supportWrapper = document.querySelector(".support-wrapper");
    if (supportWrapper) {
        if (showFeeds) supportWrapper.style.removeProperty("display");
        else supportWrapper.style.setProperty("display", "none", "important");
    }
    const heroBannerBackground = document.querySelector(".hero-banner-background");
    if (heroBannerBackground) {
        if (showFeeds) heroBannerBackground.classList.remove("hidden");
        else heroBannerBackground.classList.add("hidden");
    }
    const carouselEnabled = window.auth ? window.auth.getSetting("vyla_carousel_enabled", !0) : !0,
        currentCarousel = getHomePageCarousel();
    if (!currentCarousel && carouselEnabled) {
        const homeConfig = getHeroConfigForPage("home");
        if (homeConfig && homeConfig.container) {
            homeConfig.container.style.display = "flex";
            await createAndInitCarousel(homeConfig);
        }
    } else if (currentCarousel && carouselEnabled) currentCarousel.resume();
    const spotlightCarousel = document.getElementById("spotlight-carousel"),
        spotlightSkeleton = document.getElementById("spotlight-skeleton");
    if (spotlightCarousel && spotlightSkeleton) {
        spotlightSkeleton.style.cssText = "cursor:default;pointer-events:auto;user-select:none;touch-action:none;";
        try {
            const data = await fetchFromTMDB("/trending/all/week", {
                page: 1
            });
            if (data && data.results && data.results.length > 0) {
                const items = data.results.filter(i => i.backdrop_path && i.overview && i.overview.length > 20).slice(0, 20),
                    track = spotlightCarousel.querySelector(".spotlight-track");
                track.style.cssText = "touch-action:pan-x pan-y;cursor:default!important;opacity:0;pointer-events:none;transition:opacity 0.25s ease;";
                spotlightCarousel.querySelectorAll(".spotlight-arrow").forEach(el => el.remove());
                track.innerHTML = "";
                if (track._cleanup) {
                    track._cleanup();
                    track._cleanup = null;
                }
                const createSlide = async (item, index) => {
                    const type = determineContentType(item),
                        logoData = await getLogoPathForItem(type, item.id),
                        slideWrapper = document.createElement("div");
                    slideWrapper.className = "spotlight-slide";
                    const banner = document.createElement("div");
                    banner.className = "spotlight-banner";
                    const useTextTitles = window.auth.getSetting("vyla_text_titles", !1);
                    let logoHtml = "";
                    if (logoData && logoData.file_path && !useTextTitles) logoHtml = `<img src="${getImagePath(logoData.file_path, "o")}" class="spotlight-logo" alt="${item.title || item.name}" draggable="false" style="${logoData.aspect_ratio ? `aspect-ratio: ${logoData.aspect_ratio}` : ""}">`;
                    banner.innerHTML = `<div class="spotlight-bg" style="background-image: url('${getImagePath(item.backdrop_path, "o")}')"></div><div class="spotlight-overlay"></div><div class="spotlight-content"><span class="spotlight-badge">Trending #${index + 1}</span><div class="spotlight-title-container">${logoHtml}${useTextTitles || !logoData?.file_path ? `<h2 class="spotlight-text-title">${item.title || item.name}</h2>` : ""}</div><p>${item.overview}</p><div class="spotlight-actions"><button class="cta-button play-btn"><i class="fas fa-play"></i> Play</button><button class="cta-button outline info-btn"><i class="fas fa-info"></i> More Info</button></div></div>`;
                    banner.querySelector(".play-btn").onclick = e => {
                        e.stopPropagation();
                        openTheatreMode(type, item.id, item.title || item.name, null, null, item.poster_path);
                    };
                    banner.querySelector(".info-btn").onclick = e => {
                        e.stopPropagation();
                        openDetailsOverlay(type, item.id);
                    };
                    slideWrapper.appendChild(banner);
                    return slideWrapper;
                };
                const clonesCount = 4,
                    itemsWithClones = [...items.slice(-clonesCount), ...items, ...items.slice(0, clonesCount)],
                    slides = await Promise.all(itemsWithClones.map(async (item, i) => {
                        let realIndex;
                        if (i < clonesCount) realIndex = items.length - clonesCount + i;
                        else if (i >= items.length + clonesCount) realIndex = i - (items.length + clonesCount);
                        else realIndex = i - clonesCount;
                        return createSlide(item, realIndex);
                    }));
                slides.forEach(s => track.appendChild(s));
                const prevBtn = document.createElement("button");
                prevBtn.className = "spotlight-arrow prev";
                prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
                prevBtn.ariaLabel = "Previous Slide";
                const nextBtn = document.createElement("button");
                nextBtn.className = "spotlight-arrow next";
                nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
                nextBtn.ariaLabel = "Next Slide";
                spotlightCarousel.appendChild(prevBtn);
                spotlightCarousel.appendChild(nextBtn);
                spotlightCarousel.classList.add("hidden");
                const getSlideWidth = () => {
                    const slide = track.querySelector(".spotlight-slide");
                    return slide ? slide.offsetWidth : 0;
                };
                let isInitialized = !1;
                const initScroll = () => {
                    const slideWidth = getSlideWidth();
                    if (slideWidth > 0 && !isInitialized) {
                        const expectedPos = clonesCount * slideWidth;
                        track.style.scrollBehavior = "auto";
                        track.style.scrollSnapType = "none";
                        track.scrollLeft = expectedPos;
                        track.offsetHeight;
                        requestAnimationFrame(() => {
                            track.style.scrollSnapType = "";
                            track.style.scrollBehavior = "";
                            track.style.opacity = "1";
                            track.style.pointerEvents = "auto";
                            isInitialized = !0;
                        });
                    }
                };
                requestAnimationFrame(initScroll);
                setTimeout(initScroll, 50);
                setTimeout(initScroll, 200);
                prevBtn.addEventListener("click", () => track.scrollBy({
                    left: -getSlideWidth(),
                    behavior: "smooth"
                }));
                nextBtn.addEventListener("click", () => track.scrollBy({
                    left: getSlideWidth(),
                    behavior: "smooth"
                }));
                let isJumping = !1,
                    scrollTimeout;
                const handleInfiniteScroll = () => {
                    if (isJumping) return;
                    const slideWidth = getSlideWidth();
                    if (!slideWidth) return;
                    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) track.style.willChange = "auto";
                    const scrollLeft = track.scrollLeft,
                        realSetWidth = items.length * slideWidth;
                    let targetScrollLeft = scrollLeft,
                        needsJump = !1;
                    if (scrollLeft < slideWidth * (clonesCount - .5)) {
                        targetScrollLeft = scrollLeft + realSetWidth;
                        needsJump = !0;
                    } else if (scrollLeft > (items.length + clonesCount - .5) * slideWidth) {
                        targetScrollLeft = scrollLeft - realSetWidth;
                        needsJump = !0;
                    }
                    if (needsJump) {
                        isJumping = !0;
                        track.style.scrollBehavior = "auto";
                        track.style.scrollSnapType = "none";
                        Array.from(track.children).forEach(c => c.style.transition = "none");
                        track.scrollLeft = targetScrollLeft;
                        const newActiveIndex = Math.round(targetScrollLeft / slideWidth),
                            allSlides = Array.from(track.children);
                        track.querySelector(".spotlight-slide.active")?.classList.remove("active");
                        if (allSlides[newActiveIndex]) allSlides[newActiveIndex].classList.add("active");
                        track.offsetHeight;
                        requestAnimationFrame(() => {
                            track.style.scrollBehavior = "";
                            track.style.scrollSnapType = "";
                            Array.from(track.children).forEach(c => c.style.transition = "");
                            isJumping = !1;
                        });
                    }
                };
                if ("onscrollend" in window) track.addEventListener("scrollend", handleInfiniteScroll);
                else {
                    const scrollHandler = () => {
                        clearTimeout(scrollTimeout);
                        scrollTimeout = setTimeout(handleInfiniteScroll, 100);
                    };
                    track._scrollHandler = scrollHandler;
                    track.addEventListener("scroll", scrollHandler, {
                        passive: !0
                    });
                }
                const observer = new IntersectionObserver(entries => {
                    if (isJumping) return;
                    entries.forEach(entry => {
                        if (entry.isIntersecting && entry.intersectionRatio > .55) entry.target.classList.add("active");
                        else entry.target.classList.remove("active");
                    });
                }, {
                    root: track,
                    threshold: .55
                });
                slides.forEach(slide => observer.observe(slide));
                const cleanupCarousel = () => {
                    if (observer) observer.disconnect();
                    if (track._scrollHandler) {
                        track.removeEventListener("scroll", track._scrollHandler);
                        track.removeEventListener("scrollend", handleInfiniteScroll);
                    }
                    track._cleanup = null;
                };
                track._cleanup = cleanupCarousel;
                spotlightSkeleton.classList.add("hidden");
                spotlightCarousel.classList.remove("hidden");
                spotlightCarousel.style.setProperty("display", "block", "important");
            }
        } catch (e) {
            spotlightSkeleton.classList.add("hidden");
        }
    }
    renderHistoryRow();
    renderFavoritesRow();
    renderWatchLaterRow();
    const homeTabs = document.getElementById("home-tabs"),
        tabContents = document.querySelectorAll(".tab-content"),
        hiddenFeedPlaceholder = document.getElementById("home-hidden-feed-placeholder"),
        initialStyle = document.getElementById("initial-feed-state");
    if (!showFeeds) {
        if (homeTabs) homeTabs.classList.add("hidden");
        tabContents.forEach(el => {
            el.classList.add("hidden");
            el.classList.remove("active");
        });
        if (hiddenFeedPlaceholder) {
            hiddenFeedPlaceholder.classList.remove("hidden");
            hiddenFeedPlaceholder.style.display = "flex";
        }
    } else {
        if (hiddenFeedPlaceholder) {
            hiddenFeedPlaceholder.classList.add("hidden");
            hiddenFeedPlaceholder.style.display = "none";
        }
        if (homeTabs) homeTabs.classList.remove("hidden");
        if (window.location.pathname.startsWith("/search/")) {
            if (homeTabs) homeTabs.classList.add("hidden");
            const heroCarouselNav = document.getElementById("heroCarouselNav");
            if (heroCarouselNav) heroCarouselNav.style.display = "none";
        }
        const activeTabBtn = document.querySelector(".tab-link.active") || document.querySelector('.tab-link[data-tab="discover"]'),
            activeTabId = activeTabBtn ? activeTabBtn.dataset.tab : "discover",
            activeContent = document.getElementById(`${activeTabId}-content`);
        if (activeContent) {
            activeContent.classList.remove("hidden");
            activeContent.classList.add("active");
        }
        const path = window.location.pathname;
        if (path.startsWith("/movies") || path.startsWith("/tv-shows")) {
            const tabType = path.startsWith("/movies") ? "movies" : "tv-shows",
                tabBtn = document.querySelector(`.tab-link[data-tab="${tabType}"]`);
            if (tabBtn) tabBtn.click();
            if (initialStyle) initialStyle.remove();
            return;
        }
        if (activeTabId !== "discover") {
            if (initialStyle) initialStyle.remove();
            return;
        }
        const sections = [{
            key: "vyla_cache_latest_releases",
            el: getElement("discover-latest-releases-grid"),
            ep: "/discover/movie",
            p: {
                sort_by: "primary_release_date.desc",
                "primary_release_date.lte": new Date().toISOString().split("T")[0],
                "vote_count.gte": 50,
                page: 1
            },
            msg: "No recent releases found.",
            sl: 20
        },
        {
            key: "vyla_cache_4k_releases",
            el: awardsSeasonGrid,
            ep: "/discover/movie",
            p: {
                sort_by: "popularity.desc",
                "vote_average.gte": 7.5,
                "vote_count.gte": 1000,
                page: 1
            },
            msg: "No high quality releases found.",
            sl: 20
        },
        {
            key: "vyla_cache_top_rated",
            el: communityFavoritesGrid,
            ep: "/movie/top_rated",
            p: {
                page: 1,
                region: "US"
            },
            msg: "No top rated movies found.",
            sl: 20
        },
        {
            key: "vyla_cache_netflix_movies",
            el: hboHighlightsGrid,
            ep: "/discover/movie",
            p: {
                with_watch_providers: "8",
                watch_region: "US",
                sort_by: "popularity.desc",
                page: 1
            },
            msg: "No movies on Netflix found.",
            sl: 20
        },
        {
            key: "vyla_cache_action_movies",
            el: actionMoviesGrid,
            ep: "/discover/movie",
            p: {
                with_genres: "28",
                sort_by: "popularity.desc",
                page: 1
            },
            msg: "No action movies found.",
            sl: 20
        },
        {
            key: "vyla_cache_trending",
            el: getElement("trending-grid"),
            ep: "/trending/all/day",
            p: {
                page: 1
            },
            msg: "No trending content found.",
            sl: 20
        },
        {
            key: "vyla_cache_staff_picks",
            el: getElement("staff-picks-grid"),
            custom: !0,
            msg: "No staff picks found.",
            sl: 20
        }
        ];
        sections.forEach(section => {
            if (section.el) {
                renderSkeletonGrid(section.el, 10);
                if (section.custom) loadStaffPicks(section.el, section.msg, section.sl);
                else fetchAndCache(section.key, () => fetchFromTMDB(section.ep, section.p), 3).then(data => {
                    const validResults = data?.results?.filter(item => {
                        const type = determineContentType(item).toLowerCase(),
                            itemId = item.id,
                            hasPosterOrBackdrop = item.poster_path || item.backdrop_path;
                        return typeof itemId !== "undefined" && itemId !== null && !isNaN(Number(itemId)) && (type === "movie" || type === "tv") && hasPosterOrBackdrop;
                    }).slice(0, section.sl);
                    renderContentGrid(section.el, validResults, section.msg);
                    setupContentRowScrollers();
                }).catch(() => {
                    section.el.innerHTML = "";
                });
            }
        });
        loadFeaturedCollection();
        loadPersonalizedRecommendations();
    }
    if (initialStyle) initialStyle.remove();
}
async function loadLocalViewAllPage(page = 1) {
    const grid = document.getElementById("view-all-grid"),
        paginationContainer = document.getElementById("view-all-pagination");
    if (page === 1) renderSkeletonGrid(grid, 20);
    const viewAllPage = document.getElementById("view-all-page");
    if (viewAllPage) {
        viewAllPage.scrollTo({
            top: 0,
            behavior: "smooth"
        });
        requestAnimationFrame(applyMaintenanceLayout);
    }
    currentViewAllState.page = page;
    const category = currentViewAllState.localCategory;
    let items = [];
    if (window.auth && window.auth.currentUser) {
        if (category === "favorites") items = window.auth.currentUser.favorites || [];
        else if (category === "watchLater") items = window.auth.currentUser.watchLater || [];
        else if (category === "history") items = Object.values(window.auth.currentUser.watchProgress || {});
    }
    if (category === "favorites" || category === "watchLater") items.sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0));
    else if (category === "history") items.sort((a, b) => (b.last_updated || 0) - (a.last_updated || 0));
    const itemsPerPage = 48,
        totalPages = Math.ceil(items.length / itemsPerPage),
        startIndex = (page - 1) * itemsPerPage,
        paginatedItems = items.slice(startIndex, startIndex + itemsPerPage);
    renderContentGrid(grid, paginatedItems, "No items found in this list.");
    renderViewAllPagination(paginationContainer, page, totalPages);
}
async function loadViewAllPage(page = 1) {
    if (currentViewAllState.mode === "local") {
        loadLocalViewAllPage(page);
        return;
    }
    const grid = document.getElementById("view-all-grid"),
        paginationContainer = document.getElementById("view-all-pagination");
    if (page === 1) renderSkeletonGrid(grid, 20);
    const viewAllPage = document.getElementById("view-all-page");
    if (viewAllPage) {
        viewAllPage.scrollTo({
            top: 0,
            behavior: "smooth"
        });
        requestAnimationFrame(applyMaintenanceLayout);
    }
    currentViewAllState.page = page;
    const apiParams = {
        ...currentViewAllState.params,
        page: page
    };
    try {
        const data = await fetchFromTMDB(currentViewAllState.endpoint, apiParams);
        if (data && data.results) {
            const validResults = data.results.filter(item => item.media_type !== "person" && (item.poster_path || item.backdrop_path));
            renderContentGrid(grid, validResults, "No results found.");
            renderViewAllPagination(paginationContainer, data.page, data.total_pages);
        }
    } catch (error) {
        grid.innerHTML = '<div class="empty-state"><p>Error loading content.</p></div>';
    }
}
async function loadPageContent(pageId, params = {}) {
    if (window.realtime && typeof window.realtime.updatePresenceState === "function") window.realtime.updatePresenceState({
        page: pageId
    });
    if (pageId === "admin" && (!auth.currentUser || !["admin", "owner"].includes(auth.currentUser.role))) {
        window.location.replace("/");
        return;
    }
    const currentCarousel = getHomePageCarousel();
    if (pageId !== "home" && currentCarousel && typeof currentCarousel.pause === "function") {
        currentCarousel.pause();
        setHomePageCarousel(null);
    }
    activePageHeroConfig = getHeroConfigForPage(pageId);
    if (activePageHeroConfig?.defaultLoader && !["home", "view-all"].includes(pageId)) await activePageHeroConfig.defaultLoader(params);
    let pageAction;
    switch (pageId) {
        case "cast":
            pageAction = async () => {
                if (params.id) await loadCastPageContent(params.id);
                else {
                    const container = document.querySelector("#cast-page .container");
                    if (container) container.innerHTML = '<div class="empty-list-message"><p>No cast member specified.</p><a class="cta-button" href="/">Go Home</a></div>';
                }
            };
            break;
        case "home":
            pageAction = async () => {
                const carouselEnabled = window.auth ? window.auth.getSetting("vyla_carousel_enabled", !0) : !0,
                    existingCarousel = getHomePageCarousel();
                if (!existingCarousel && carouselEnabled) {
                    const homeConfig = getHeroConfigForPage("home");
                    if (homeConfig && homeConfig.container) {
                        homeConfig.container.style.display = "flex";
                        const carousel = new Carousel(homeConfig);
                        setHomePageCarousel(carousel);
                        await carousel.init("movie");
                    }
                } else if (existingCarousel && carouselEnabled && typeof existingCarousel.resume === "function") existingCarousel.resume();
                loadHomePageContent();
            };
            break;
        case "view-all":
            pageAction = async () => {
                if (params.mode === "local") {
                    const category = params.localCategory,
                        titles = {
                            favorites: "Your Favorites",
                            watchLater: "Watch Later",
                            history: "Watch History"
                        },
                        title = titles[category] || "View All";
                    currentViewAllState = {
                        mode: "local",
                        localCategory: category,
                        title: title,
                        page: 1
                    };
                    if (viewAllPage) {
                        viewAllPage.classList.remove("hidden");
                        viewAllPage.classList.add("active");
                    }
                    if (mainContentContainer) mainContentContainer.classList.add("hidden");
                    document.body.classList.add("view-all-mode");
                    if (viewAllTitle) viewAllTitle.textContent = title;
                    loadLocalViewAllPage(1);
                    return;
                }
                if (params.collectionType && params.genreId) {
                    const type = params.collectionType,
                        genre = params.genreId,
                        title = params.title || "Curated Collection",
                        endpoint = `/discover/${type}`,
                        apiParams = {
                            with_genres: genre,
                            sort_by: "popularity.desc",
                            "vote_count.gte": 100
                        };
                    currentViewAllState = {
                        endpoint,
                        params: apiParams,
                        title,
                        page: 1
                    };
                    if (viewAllPage) {
                        viewAllPage.classList.remove("hidden");
                        viewAllPage.classList.add("active");
                    }
                    if (mainContentContainer) mainContentContainer.classList.add("hidden");
                    document.body.classList.add("view-all-mode");
                    if (viewAllTitle) viewAllTitle.textContent = title;
                    loadViewAllPage(1);
                    return;
                }
                const slug = params.slug;
                let config = VIEW_ALL_MAPPINGS[slug];
                if (slug === "top-rated") config = params.category === "tv-shows" ? {
                    endpoint: "/tv/top_rated",
                    params: {},
                    title: "Top Rated TV Shows"
                } : {
                    endpoint: "/movie/top_rated",
                    params: {
                        region: "US"
                    },
                    title: "Top Rated Movies"
                };
                if (config) {
                    currentViewAllState = {
                        endpoint: config.endpoint,
                        params: config.params,
                        title: config.title,
                        page: 1
                    };
                    if (viewAllPage) {
                        viewAllPage.classList.remove("hidden");
                        viewAllPage.classList.add("active");
                    }
                    if (mainContentContainer) mainContentContainer.classList.add("hidden");
                    document.body.classList.add("view-all-mode");
                    if (viewAllTitle) viewAllTitle.textContent = config.title;
                    loadViewAllPage(1);
                } else {
                    if (viewAllGrid) viewAllGrid.innerHTML = '<div class="empty-state"><p>Category not found.</p></div>';
                    if (viewAllPage) {
                        viewAllPage.classList.remove("hidden");
                        viewAllPage.classList.add("active");
                    }
                    if (mainContentContainer) mainContentContainer.classList.add("hidden");
                    document.body.classList.add("view-all-mode");
                }
            };
            break;
    }
    if (pageAction) await pageAction();
}

function _performCloseOverlay(updateHistory = !0) {
    if (!detailsOverlay || !detailsOverlay.classList.contains("active")) return;
    if (updateHistory) {
        const url = new URL(window.location.href);
        url.searchParams.delete("type");
        url.searchParams.delete("id");
        url.searchParams.delete("s");
        url.searchParams.delete("e");
        url.searchParams.delete("castId");
        history.replaceState(null, "", url.href);
    }
    detailsOverlay.classList.remove("active");
    document.documentElement.classList.remove("overlay-open");
    document.body.classList.remove("overlay-open");
    unlockScroll();
    window.detailsCloseTimeout = setTimeout(() => {
        if (detailsOverlay.classList.contains("active")) return;
        const mediaView = document.getElementById("media-details-view"),
            castView = document.getElementById("cast-details-view");
        if (mediaView) mediaView.classList.remove("hidden");
        if (castView) castView.classList.add("hidden");
        if (detailsOverlayBackground) {
            detailsOverlayBackground.innerHTML = "";
            detailsOverlayBackground.style.backgroundImage = "none";
        }
        if (detailsOverlayTitleContainer) detailsOverlayTitleContainer.innerHTML = "";
        if (overlayCastGrid) overlayCastGrid.innerHTML = "";
        if (overlayEpisodesGrid) overlayEpisodesGrid.innerHTML = "";
        detailsOverlay.dataset.id = "";
        window.detailsCloseTimeout = null;
    }, 500);
}

function closeDetailsOverlay() {
    if (currentOverlayController) {
        currentOverlayController.abort();
        currentOverlayController = null;
    }
    const currentPageId = document.body.dataset.pageContext;
    if (window.realtime && typeof window.realtime.updatePresenceState === "function") window.realtime.updatePresenceState({
        page: currentPageId,
        watching: null,
        tmdbId: null
    });
    _performCloseOverlay(!0);
}

function closeDropdownMenu() {
    if (dropdownMenu) dropdownMenu.classList.remove("open");
    if (hamburgerBtn) {
        hamburgerBtn.setAttribute("aria-expanded", "false");
        const mainIcon = hamburgerBtn.querySelector(".main-icon");
        if (mainIcon) mainIcon.className = "fas fa-bars main-icon";
    }
    document.body.classList.remove("fullscreen-menu-open");
}

function openDropdownMenu() {
    if (dropdownMenu && hamburgerBtn) {
        dropdownMenu.classList.add("open");
        hamburgerBtn.setAttribute("aria-expanded", "true");
        const mainIcon = hamburgerBtn.querySelector(".main-icon");
        if (mainIcon) mainIcon.className = "fas fa-times main-icon";
    }
    document.body.classList.add("fullscreen-menu-open");
}
let homeMoviesLoaded = !1;

function loadMovieTabData() {
    if (homeMoviesLoaded) return;
    homeMoviesLoaded = !0;
    const sections = [{
        key: "vyla_cache_movies_latest",
        el: document.getElementById("movies-latest-grid"),
        ep: "/movie/now_playing",
        p: {
            region: "US",
            page: 1
        },
        msg: "No movies in cinemas found.",
        sl: 20
    },
    {
        key: "vyla_cache_movies_4k",
        el: document.getElementById("movies-4k-grid"),
        ep: "/discover/movie",
        p: {
            sort_by: "popularity.desc",
            "vote_count.gte": 500,
            "vote_average.gte": 7,
            page: 1
        },
        msg: "No 4K releases found.",
        sl: 20
    },
    {
        key: "vyla_cache_movies_top_rated",
        el: document.getElementById("movies-top-rated-grid"),
        ep: "/movie/top_rated",
        p: {
            region: "US",
            page: 1
        },
        msg: "No top rated movies found.",
        sl: 20
    }
    ];
    sections.forEach(section => {
        if (section.el) {
            renderSkeletonGrid(section.el, 10);
            fetchAndCache(section.key, () => fetchFromTMDB(section.ep, section.p), 3).then(data => {
                const validResults = data?.results?.filter(item => item.poster_path || item.backdrop_path).slice(0, section.sl);
                renderContentGrid(section.el, validResults, section.msg);
                setupContentRowScrollers();
            }).catch(() => {
                section.el.innerHTML = "";
            });
        }
    });
    const providerSelect = document.getElementById("movies-provider-select");
    if (providerSelect) providerSelect.dispatchEvent(new Event("change"));
    const genreSelect = document.getElementById("movies-genre-select");
    if (genreSelect) genreSelect.dispatchEvent(new Event("change"));
}
let homeTvShowsLoaded = !1;

function loadTvShowTabData() {
    if (homeTvShowsLoaded) return;
    homeTvShowsLoaded = !0;
    const sections = [{
        key: "vyla_cache_tv_on_the_air",
        el: document.getElementById("tv-on-the-air-grid"),
        ep: "/tv/on_the_air",
        p: {
            page: 1
        },
        msg: "No shows on the air found.",
        sl: 20
    },
    {
        key: "vyla_cache_tv_top_rated",
        el: document.getElementById("tv-top-rated-grid"),
        ep: "/tv/top_rated",
        p: {
            page: 1
        },
        msg: "No top rated shows found.",
        sl: 20
    },
    {
        key: "vyla_cache_tv_popular",
        el: document.getElementById("tv-popular-grid"),
        ep: "/tv/popular",
        p: {
            page: 1
        },
        msg: "No popular shows found.",
        sl: 20
    }
    ];
    sections.forEach(section => {
        if (section.el) {
            renderSkeletonGrid(section.el, 10);
            fetchAndCache(section.key, () => fetchFromTMDB(section.ep, section.p), 3).then(data => {
                const validResults = data?.results?.filter(item => item.poster_path || item.backdrop_path).slice(0, section.sl);
                renderContentGrid(section.el, validResults, section.msg);
                setupContentRowScrollers();
            }).catch(() => {
                section.el.innerHTML = "";
            });
        }
    });
    const providerSelect = document.getElementById("tv-provider-select");
    if (providerSelect) providerSelect.dispatchEvent(new Event("change"));
    const genreSelect = document.getElementById("tv-genre-select");
    if (genreSelect) genreSelect.dispatchEvent(new Event("change"));
}

function handleHomeTabClick(e) {
    const clickedTab = e.target.closest(".tab-link");
    if (!clickedTab) return;
    const tabType = clickedTab.dataset.tab;
    document.querySelectorAll(".home-tabs .tab-link").forEach(tab => tab.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach(content => {
        content.classList.remove("active");
        content.classList.add("hidden");
    });
    clickedTab.classList.add("active");
    const activeContent = document.getElementById(`${tabType}-content`);
    if (activeContent) {
        activeContent.classList.remove("hidden");
        activeContent.classList.add("active");
    }
    if (tabType === "movies") loadMovieTabData();
    else if (tabType === "tv-shows") loadTvShowTabData();
}
async function fetchAllPaginatedResults(endpoint, params) {
    let allResults = [],
        currentPage = 1;
    const maxPages = 10;
    while (currentPage <= maxPages) {
        const data = await fetchFromTMDB(endpoint, {
            ...params,
            page: currentPage
        });
        if (data && data.results && data.results.length > 0) {
            allResults = allResults.concat(data.results);
            if (currentPage >= data.total_pages) break;
            currentPage++;
        } else break;
    }
    return allResults;
}
async function showViewAllPage(title, endpoint, params) {
    if (!mainContentContainer || !viewAllPage) return;
    preserveCurrentBackground();
    updateOverlayBackgrounds();
    lastScrollY = window.scrollY;
    mainContentContainer.classList.add("hidden");
    viewAllPage.classList.remove("hidden");
    viewAllPage.classList.add("active");
    document.body.classList.add("view-all-mode");
    viewAllPage.scrollTop = 0;
    viewAllTitle.textContent = title;
    requestAnimationFrame(applyMaintenanceLayout);
    renderSkeletonGrid(viewAllGrid, 20);
    const results = await fetchAllPaginatedResults(endpoint, params);
    renderContentGrid(viewAllGrid, results, `No results found for "${title}".`);
}

function hideViewAllPage() {
    const mainContainer = document.getElementById("main-content-container"),
        viewAllPage = document.getElementById("view-all-page");
    if (!mainContainer || !viewAllPage) return;
    viewAllPage.style.transition = "opacity 0.3s ease, transform 0.3s ease";
    viewAllPage.style.opacity = "0";
    viewAllPage.style.transform = "translateY(20px)";
    setTimeout(() => {
        viewAllPage.classList.add("hidden");
        viewAllPage.classList.remove("active");
        document.body.classList.remove("view-all-mode");
        mainContainer.classList.remove("hidden");
        mainContainer.style.opacity = "0";
        requestAnimationFrame(() => {
            mainContainer.style.transition = "opacity 0.4s ease";
            mainContainer.style.opacity = "1";
            if (typeof lastScrollY !== "undefined" && lastScrollY > 0) window.scrollTo({
                top: lastScrollY,
                behavior: "instant"
            });
            applyMaintenanceLayout();
        });
        viewAllPage.style.opacity = "";
        viewAllPage.style.transform = "";
    }, 300);
}

function handleViewAllBack() {
    const viewAllPage = document.getElementById("view-all-page"),
        mainContainer = document.getElementById("main-content-container");
    if (viewAllPage && !viewAllPage.classList.contains("hidden")) {
        if (viewAllPage) {
            viewAllPage.classList.add("hidden");
            viewAllPage.classList.remove("active");
        }
        if (mainContainer) mainContainer.classList.remove("hidden");
        document.body.classList.remove("view-all-mode");
    } else window.history.back();
}

function renderViewAllPagination(container, currentPage, totalPages) {
    if (!container) return;
    container.innerHTML = "";
    if (totalPages <= 1) return;
    const prevBtn = document.createElement("button");
    prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i> Previous';
    prevBtn.disabled = currentPage === 1;
    prevBtn.onclick = () => loadViewAllPage(currentPage - 1);
    const nextBtn = document.createElement("button");
    nextBtn.innerHTML = 'Next <i class="fas fa-chevron-right"></i>';
    nextBtn.disabled = currentPage >= totalPages;
    nextBtn.onclick = () => loadViewAllPage(currentPage + 1);
    const infoSpan = document.createElement("span");
    infoSpan.className = "page-info";
    infoSpan.textContent = `Page ${currentPage} of ${totalPages > 500 ? 500 : totalPages}`;
    container.appendChild(prevBtn);
    container.appendChild(infoSpan);
    container.appendChild(nextBtn);
}

function setupViewAllButtons() {
    document.querySelectorAll(".view-all-link").forEach(button => {
        if (button.id === "clear-history-btn") return;
        button.addEventListener("click", e => {
            e.preventDefault();
            handleViewAllClick(button);
        });
    });
}

function handleViewAllClick(source) {
    lastScrollY = window.scrollY;
    const title = source.dataset.title || (source.querySelector("span") ? source.querySelector("span").textContent : "Collection"),
        viewAllPage = document.getElementById("view-all-page"),
        titleEl = document.getElementById("view-all-title"),
        mainContainer = document.getElementById("main-content-container");
    let endpoint, params, category, slug, type;
    if (source.dataset.mode === "local") {
        category = source.dataset.category;
        currentViewAllState = {
            mode: "local",
            localCategory: category,
            title: title,
            page: 1
        };
        loadLocalViewAllPage(1);
    } else if (source.dataset.endpoint) {
        endpoint = source.dataset.endpoint;
        params = JSON.parse(source.dataset.params || "{}");
        currentViewAllState = {
            mode: "api",
            endpoint,
            params,
            title,
            page: 1
        };
        slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
        type = endpoint.includes("/tv") ? "tv" : "movie";
        loadViewAllPage(1);
    } else {
        const genre = source.dataset.genre;
        type = source.dataset.type;
        endpoint = `/discover/${type}`;
        params = {
            with_genres: genre,
            sort_by: "popularity.desc",
            "vote_count.gte": 100
        };
        currentViewAllState = {
            mode: "api",
            endpoint,
            params,
            title,
            page: 1
        };
        slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
        loadViewAllPage(1);
    }
    if (titleEl) titleEl.textContent = title;
    if (viewAllPage) {
        viewAllPage.classList.remove("hidden");
        viewAllPage.classList.add("active");
    }
    if (mainContainer) mainContainer.classList.add("hidden");
    document.body.classList.add("view-all-mode");
    updateOverlayBackgrounds();
}
let preservedOverlayBackground = null;

function preserveCurrentBackground() {
    const currentBodyBg = getComputedStyle(document.body).getPropertyValue("--current-body-bg").trim();
    if (currentBodyBg) {
        preservedOverlayBackground = currentBodyBg;
        document.body.style.setProperty("--overlay-body-bg", preservedOverlayBackground);
        return !0;
    } else {
        const computedBg = getComputedStyle(document.body).backgroundColor;
        if (computedBg && computedBg !== "rgba(0, 0, 0, 0)") {
            const rgbMatch = computedBg.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
            if (rgbMatch) {
                preservedOverlayBackground = `${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}`;
                document.body.style.setProperty("--overlay-body-bg", preservedOverlayBackground);
                return !0;
            }
        }
    }
    return !1;
}

function updateOverlayBackgrounds() {
    if (!preservedOverlayBackground) preserveCurrentBackground();
    else document.body.style.setProperty("--overlay-body-bg", preservedOverlayBackground);
    document.querySelectorAll("#details-overlay .details-overlay-pane, #cast-details-overlay .details-overlay-pane, #settings-overlay .details-overlay-pane, #feedback-survey-overlay .details-overlay-pane, #login-modal-overlay .details-overlay-pane, #help-overlay .details-overlay-pane, #view-all-page, .footer, .hero-fade-top").forEach(pane => {
        if (pane.closest(".details-overlay.active, #cast-details-overlay.active, #settings-overlay.active, #feedback-survey-overlay.active, #help-overlay.active")) return;
        pane.style.setProperty("--random-bg", "var(--primary-accent)");
    });
}

function setupDetailsOverlay() {
    if (!detailsOverlay) return;
    if (detailsOverlayClose) detailsOverlayClose.addEventListener("click", () => setTimeout(closeDetailsOverlay, 0));
    if (detailsOverlayBackdrop) detailsOverlayBackdrop.addEventListener("click", closeDetailsOverlay);
    setupOverlayScrollFade(detailsOverlay);
}
async function handleInlineSearch(query) {
    const tabs = document.getElementById("home-tabs"),
        searchView = document.getElementById("inline-search-view"),
        searchGrid = document.getElementById("inline-search-grid"),
        hiddenFeedPlaceholder = document.getElementById("home-hidden-feed-placeholder"),
        showFeeds = window.auth ? window.auth.getSetting("vyla_show_home_feeds", !0) : !0;
    if (!searchView || !tabs) return;
    tabs.classList.add("hidden");
    const tabContents = document.querySelectorAll(".tab-content"),
        hero = document.getElementById("homePageHeroBanner"),
        heroConfig = getHeroConfigForPage("home"),
        heroNav = document.getElementById("heroCarouselNav"),
        prevBtn = document.getElementById("heroPrevBtn"),
        nextBtn = document.getElementById("heroNextBtn"),
        homeFeedSections = [historySection, favoritesSection, watchLaterSection, personalizedRecommendationsSection],
        collectionsSection = document.querySelector(".collections-section");
    const toggleHomeFeedVisibility = visible => {
        const action = visible ? "remove" : "add";
        if (tabs) tabs.classList[action]("hidden");
        if (collectionsSection) collectionsSection.classList[action]("hidden");
        if (visible) document.body.style.removeProperty("--current-body-bg-override");
        else document.body.style.setProperty("--current-body-bg-override", getComputedStyle(document.documentElement).getPropertyValue("--background-color-page").trim());
        const supportWrapper = document.querySelector(".support-wrapper");
        if (supportWrapper) {
            if (visible) supportWrapper.style.removeProperty("display");
            else supportWrapper.style.setProperty("display", "none", "important");
        }
        const heroBannerBackground = document.querySelector(".hero-banner-background");
        if (heroBannerBackground) {
            if (visible) heroBannerBackground.classList.remove("hidden");
            else heroBannerBackground.classList.add("hidden");
        }
        if (hiddenFeedPlaceholder) {
            if (visible && !showFeeds) {
                hiddenFeedPlaceholder.style.display = "flex";
                hiddenFeedPlaceholder.classList.remove("hidden-search");
            } else {
                hiddenFeedPlaceholder.style.display = "none";
                if (!visible) hiddenFeedPlaceholder.classList.add("hidden-search");
            }
        }
        tabContents.forEach(el => {
            el.classList[action]("hidden");
            if (!visible) el.classList.remove("active");
        });
        homeFeedSections.forEach(section => {
            if (section) section.classList[action]("hidden");
        });
    };
    if (!query) {
        document.body.removeAttribute("data-page-context");
        const activeTabBtn = document.querySelector(".tab-link.active") || document.querySelector('.tab-link[data-tab="discover"]'),
            activeTabId = activeTabBtn.dataset.tab;
        if (showFeeds) {
            toggleHomeFeedVisibility(!0);
            tabContents.forEach(content => {
                content.style.removeProperty("display");
                if (content.id === activeTabId + "-content") {
                    content.classList.remove("hidden");
                    content.classList.add("active");
                } else {
                    content.classList.add("hidden");
                    content.classList.remove("active");
                }
            });
            if (hiddenFeedPlaceholder) hiddenFeedPlaceholder.style.removeProperty("display");
            renderHistoryRow();
            renderFavoritesRow();
            renderWatchLaterRow();
            loadPersonalizedRecommendations();
        } else {
            toggleHomeFeedVisibility(!1);
            if (hiddenFeedPlaceholder) {
                hiddenFeedPlaceholder.style.setProperty("display", "flex", "important");
                hiddenFeedPlaceholder.classList.remove("hidden-search");
            }
        }
        if (hero) hero.classList.remove("hidden");
        if (heroNav) heroNav.style.display = "flex";
        if (prevBtn) prevBtn.style.display = "flex";
        if (nextBtn) nextBtn.style.display = "flex";
        searchView.classList.add("hidden");
        searchGrid.innerHTML = "";
        if (window.location.pathname.startsWith("/search/")) history.pushState({}, "", "/");
        updatePageMetadata(defaultMetadata.title, defaultMetadata.description);
        if (homePageCarousel) {
            homePageCarousel.disabled = !1;
            homePageCarousel.resume();
            homePageCarousel.renderSlide(homePageCarousel.currentIndex);
        }
        return;
    }
    if (heroNav) heroNav.style.display = "none";
    if (prevBtn) prevBtn.style.display = "none";
    if (nextBtn) nextBtn.style.display = "none";
    const defaultBg = getComputedStyle(document.documentElement).getPropertyValue("--background-color-page").trim().replace(/\s+/g, "");
    document.body.style.setProperty("--current-body-bg-override", defaultBg);
    document.body.style.setProperty("--current-body-bg", defaultBg);
    toggleHomeFeedVisibility(!1);
    tabContents.forEach(el => {
        el.style.setProperty("display", "none", "important");
        el.classList.remove("active");
    });
    const encodedQuery = encodeURIComponent(query).replace(/%20/g, "+"),
        searchUrl = `/search/${encodedQuery}`;
    if (window.location.pathname !== searchUrl) history.pushState({
        query
    }, "", searchUrl);
    updatePageMetadata(`${query} - Vyla`, `Search results for ${query}`, null);
    if (hero) hero.classList.remove("hidden");
    searchView.classList.remove("hidden");
    renderSkeletonGrid(searchGrid, 20);
    try {
        const data = await fetchFromTMDB("/search/multi", {
            query,
            page: 1,
            include_adult: !1,
            language: "en-US"
        });
        if (navbarInlineSearchInput && navbarInlineSearchInput.value.trim() !== query) return;
        if (data && data.results) {
            const results = data.results.filter(item => item.media_type !== "person" && (item.poster_path || item.backdrop_path));
            renderContentGrid(searchGrid, results, `No results found for "${query}"`);
            if (results.length > 0 && heroConfig) {
                const topItem = results[0],
                    type = determineContentType(topItem),
                    partialHeroData = {
                        id: topItem.id,
                        type,
                        title: "",
                        overview: "",
                        backdrop_path: topItem.backdrop_path || topItem.poster_path,
                        poster_path: topItem.poster_path,
                        logo_object: null,
                        hero_trailer_key: null
                    };
                if (!searchView.classList.contains("hidden")) updateHeroBannerDisplay(heroConfig, partialHeroData);
                const imgPath = getImagePath(topItem.backdrop_path || topItem.poster_path, "l"),
                    dynamicColoringEnabled = window.auth ? window.auth.getSetting("vyla_dynamic_coloring", !0) : !0;
                if (imgPath && dynamicColoringEnabled) extractDominantColor(imgPath).then(colors => {
                    if (colors && colors.primary) applyHeroColor(colors.primary);
                });
                else applyHeroColor(null);
                const [logo, trailer] = await Promise.all([getLogoPathForItem(type, topItem.id), getTrailerKeyForItem(type, topItem.id)]);
                if (navbarInlineSearchInput && navbarInlineSearchInput.value.trim() !== query) return;
                const fullHeroData = {
                    id: topItem.id,
                    type,
                    title: topItem.title || topItem.name,
                    overview: topItem.overview,
                    backdrop_path: topItem.backdrop_path || topItem.poster_path,
                    poster_path: topItem.poster_path,
                    logo_object: logo,
                    hero_trailer_key: trailer
                };
                if (!searchView.classList.contains("hidden")) updateHeroBannerDisplay(heroConfig, fullHeroData);
            } else if (heroConfig) {
                updateHeroBannerDisplay(heroConfig, {
                    title: "No Results Found",
                    overview: `We couldn't find any matches for "${query}". Please try a different search.`,
                    id: null,
                    type: null,
                    logo_object: null,
                    hero_trailer_key: null
                });
                if (heroConfig.background) {
                    const existingIframe = heroConfig.background.querySelector("iframe.hero-video-background");
                    if (existingIframe) {
                        if (existingIframe._cleanup) existingIframe._cleanup();
                        else {
                            existingIframe.src = "";
                            existingIframe.remove();
                        }
                    }
                }
            }
        } else {
            searchGrid.innerHTML = '<div class="empty-state"><p>No results found.</p></div>';
            if (heroConfig) {
                updateHeroBannerDisplay(heroConfig, {
                    title: "No Results Found",
                    overview: "We couldn't find what you're looking for.",
                    backdrop_path: "/images/background.png",
                    id: null,
                    type: null,
                    logo_object: null,
                    hero_trailer_key: null
                });
                if (heroConfig.background) heroConfig.background.style.backgroundImage = "url('/images/thumbnail.png')";
            }
        }
    } catch (error) { }
}

function setupHeroSearchLogic() {
    if (window._heroSearchCleanup) {
        window._heroSearchCleanup();
        window._heroSearchCleanup = null;
    }
    const heroWrapper = document.getElementById("heroSearchWrapper"),
        heroInput = document.getElementById("heroSearchInput"),
        navContainer = document.querySelector(".nav-search-container");
    if (!heroWrapper || !heroInput) return;
    const carouselEnabled = window.auth ? window.auth.getSetting("vyla_carousel_enabled", !0) : !0,
        onBlur = () => {
            heroWrapper.style.transform = "";
            heroWrapper.style.borderColor = "";
        },
        onInput = e => {
            if (typeof navbarInlineSearchInput !== "undefined" && navbarInlineSearchInput) navbarInlineSearchInput.value = e.target.value;
            const isAi = document.getElementById("ai-mode-toggle")?.checked || document.getElementById("navbar-ai-mode-toggle")?.checked;
            if (isAi) return;
            const query = e.target.value.trim();
            clearTimeout(window.heroSearchDebounce);
            if (query.length === 0) {
                if (typeof handleInlineSearch === "function") handleInlineSearch("");
                return;
            }
            window.heroSearchDebounce = setTimeout(() => {
                if (typeof handleInlineSearch === "function") handleInlineSearch(query);
            }, 400);
        },
        onKeydown = e => {
            if (e.key === "Enter") {
                e.preventDefault();
                const query = heroInput.value.trim();
                if (!query) return;
                if (navbarInlineSearchInput) navbarInlineSearchInput.value = query;
                if (typeof handleInlineSearch === "function") handleInlineSearch(query);
                else window.location.href = `/search?q=${encodeURIComponent(query)}`;
            }
        };
    heroInput.addEventListener("blur", onBlur);
    heroInput.addEventListener("input", onInput);
    heroInput.addEventListener("keydown", onKeydown);
    const cleanupInputListeners = () => {
        heroInput.removeEventListener("blur", onBlur);
        heroInput.removeEventListener("input", onInput);
        heroInput.removeEventListener("keydown", onKeydown);
    };
    if (navContainer) {
        if (carouselEnabled) {
            navContainer.classList.remove("faded-out");
            navContainer.classList.add("visible");
            navContainer.style.cssText = "visibility:;opacity:;transition:;";
            window._heroSearchCleanup = cleanupInputListeners;
        } else {
            navContainer.style.cssText = "visibility:hidden;opacity:0;transition:;";
            navContainer.classList.remove("visible");
            requestAnimationFrame(() => { });
            heroWrapper.style.cssText = "will-change:opacity, transform;opacity:1;pointer-events:auto;transform:scale(1);";
            if (window.getComputedStyle(heroWrapper).position === "static") heroWrapper.style.position = "relative";
            let currentState = "hero",
                hideNavTimeout = null;
            const checkPosition = () => {
                const heroContent = document.getElementById("minimal-hero-content");
                if (!heroContent || !heroContent.classList.contains("active")) return;
                const heroRect = heroWrapper.getBoundingClientRect(),
                    navRect = navContainer.getBoundingClientRect(),
                    shouldShowNav = heroRect.top <= navRect.bottom;
                if (shouldShowNav && currentState !== "nav") {
                    currentState = "nav";
                    if (hideNavTimeout) {
                        clearTimeout(hideNavTimeout);
                        hideNavTimeout = null;
                    }
                    if (heroInput && typeof navbarInlineSearchInput !== "undefined" && navbarInlineSearchInput) navbarInlineSearchInput.value = heroInput.value;
                    navContainer.style.visibility = "visible";
                    navContainer.style.transition = "opacity 0.3s ease";
                    requestAnimationFrame(() => {
                        navContainer.style.opacity = "1";
                        navContainer.classList.add("visible");
                    });
                    heroWrapper.style.transition = "opacity 0.3s ease, transform 0.3s ease";
                    heroWrapper.style.opacity = "0";
                    heroWrapper.style.pointerEvents = "none";
                    heroWrapper.style.transform = "scale(0.95)";
                } else if (!shouldShowNav && currentState !== "hero") {
                    currentState = "hero";
                    if (heroInput && typeof navbarInlineSearchInput !== "undefined" && navbarInlineSearchInput) heroInput.value = navbarInlineSearchInput.value;
                    navContainer.style.transition = "opacity 0.3s ease";
                    navContainer.style.opacity = "0";
                    navContainer.classList.remove("visible");
                    if (hideNavTimeout) clearTimeout(hideNavTimeout);
                    hideNavTimeout = setTimeout(() => {
                        if (!navContainer.classList.contains("visible")) navContainer.style.visibility = "hidden";
                        hideNavTimeout = null;
                    }, 300);
                    heroWrapper.style.transition = "opacity 0.3s ease, transform 0.3s ease";
                    heroWrapper.style.opacity = "1";
                    heroWrapper.style.pointerEvents = "auto";
                    heroWrapper.style.transform = "scale(1)";
                }
            };
            const onScroll = () => requestAnimationFrame(checkPosition),
                onResize = () => requestAnimationFrame(checkPosition);
            window.addEventListener("scroll", onScroll, {
                passive: !0
            });
            window.addEventListener("resize", onResize);
            setTimeout(() => checkPosition(), 100);
            let mutationObs = null;
            const contentNode = document.getElementById("minimal-hero-content");
            if (contentNode) {
                mutationObs = new MutationObserver(() => requestAnimationFrame(checkPosition));
                mutationObs.observe(contentNode, {
                    attributes: !0,
                    attributeFilter: ["style", "class"]
                });
            }
            window._heroSearchCleanup = () => {
                cleanupInputListeners();
                if (hideNavTimeout) clearTimeout(hideNavTimeout);
                if (mutationObs) mutationObs.disconnect();
                window.removeEventListener("resize", onResize);
                window.removeEventListener("scroll", onScroll);
            };
        }
    } else window._heroSearchCleanup = cleanupInputListeners;
}
let cachedGreeting = "",
    particlesInitialized = !1;

function updateTimeBasedGreeting() {
    const greetingEl = document.getElementById("greeting-text"),
        heroInput = document.getElementById("heroSearchInput"),
        navInput = document.getElementById("navbarInlineSearchInput");
    if (heroInput && navInput && navInput.placeholder) heroInput.placeholder = navInput.placeholder;
    if (!greetingEl) return;
    if (cachedGreeting) {
        greetingEl.innerHTML = cachedGreeting;
        return;
    }
    const hour = new Date().getHours();
    let greetings = [];
    if (hour >= 5 && hour < 12) greetings = ["Good morning.<br>Start your day with a story.", "Rise and shine.<br>What are we watching?", "Morning.<br>Ready for some entertainment?", "Top of the morning.<br>Pick your first watch.", "What would you like to watch<br>this morning?", "New day, new stories.<br>What's your pick?"];
    else if (hour >= 12 && hour < 17) greetings = ["Good afternoon.<br>Time for a break?", "Afternoon.<br>Dive into something new.", "Good afternoon.<br>The screen is yours.", "Midday escape.<br>What's next on the list?", "What would you like to watch<br>this afternoon?", "The day is halfway done.<br>Relax with a movie."];
    else greetings = ["Good evening.<br>Unwind with a favorite.", "Evening.<br>The night is young, watch something.", "Good evening.<br>Perfect time for a movie.", "Night time.<br>Let's find a hidden gem.", "Late night?<br>We have plenty to show you.", "What would you like to watch<br>this evening?", "End the day right.<br>Pick a great story."];
    cachedGreeting = greetings[Math.floor(Math.random() * greetings.length)];
    greetingEl.innerHTML = cachedGreeting;
}

function initParticles() {
    if (particlesInitialized) return;
    const el = document.getElementById("hero-particles");
    if (!el || el.children.length > 0) return;
    const icons = ["fa-film", "fa-video", "fa-tv"],
        frag = document.createDocumentFragment();
    for (let i = 0; i < 20; i++) {
        const p = document.createElement("i");
        p.className = `fas ${icons[i % icons.length]} particle`;
        const size = 1 + Math.random() * .8,
            left = Math.random() * 100,
            yOffset = Math.random() * 150,
            duration = 15 + Math.random() * 15,
            delay = -Math.random() * 20,
            rotation = (45 + Math.random() * 90) * (Math.random() > .5 ? 1 : -1),
            opacity = .2 + Math.random() * .3,
            blur = Math.random() * .5;
        p.style.setProperty("--p-left", `${left}%`);
        p.style.setProperty("--p-size", `${size}rem`);
        p.style.setProperty("--p-duration", `${duration}s`);
        p.style.setProperty("--p-delay", `${delay}s`);
        p.style.setProperty("--p-rotation", `${rotation}deg`);
        p.style.setProperty("--p-opacity", opacity);
        p.style.setProperty("--p-blur", `${blur}px`);
        p.style.setProperty("--p-y-offset", `${yOffset}px`);
        frag.appendChild(p);
    }
    el.appendChild(frag);
    particlesInitialized = !0;
}

function loadMinimalHero() {
    const container = document.getElementById("minimal-hero-container");
    if (!container || !container.classList.contains("active")) return;
    const content = document.getElementById("minimal-hero-content"),
        skeleton = document.getElementById("minimal-hero-skeleton"),
        isContentVisible = content && content.classList.contains("active") && content.style.opacity === "1",
        isSkeletonActive = skeleton && skeleton.style.display === "flex" && skeleton.style.opacity !== "0";
    if (isContentVisible || isSkeletonActive) {
        if (isContentVisible) {
            updateTimeBasedGreeting();
            initParticles();
        }
        return;
    }
    if (content) {
        content.classList.remove("active");
        content.style.opacity = "0";
        content.style.display = "none";
    }
    if (skeleton) {
        skeleton.style.display = "flex";
        void skeleton.offsetWidth;
        requestAnimationFrame(() => skeleton.style.opacity = "1");
    }
    setTimeout(() => {
        if (!container.classList.contains("active")) return;
        updateTimeBasedGreeting();
        if (skeleton) {
            skeleton.style.opacity = "0";
            setTimeout(() => {
                skeleton.style.display = "none";
                if (content) {
                    content.style.display = "flex";
                    void content.offsetWidth;
                    content.style.opacity = "1";
                    content.classList.add("active");
                }
            }, 500);
        } else if (content) {
            content.style.display = "flex";
            requestAnimationFrame(() => {
                content.style.opacity = "1";
                content.classList.add("active");
            });
        }
        initParticles();
    }, 800);
}

function cleanupParticles() {
    const el = document.getElementById("hero-particles");
    if (el && el.children.length > 0) {
        el.innerHTML = "";
        particlesInitialized = !1;
    }
}

function applyTheme(theme) {
    const html = document.documentElement,
        current = html.getAttribute("data-theme"),
        customThemes = window.auth ? window.auth.getSetting("custom_themes", []) : [],
        isCustom = theme && theme.startsWith("custom_"),
        customThemeData = isCustom ? customThemes.find(t => t.id === theme) : null;
    if (current === theme && !isCustom) return;
    if (!theme || theme === "default") {
        html.removeAttribute("data-theme");
        html.removeAttribute("style");
        if (localStorage) localStorage.removeItem("vyla_theme_cached");
    } else if (isCustom && customThemeData) {
        html.setAttribute("data-theme", "custom");
        if (localStorage) localStorage.setItem("vyla_theme_cached", theme);
        const props = customThemeData.colors,
            style = html.style,
            hexToRgb = hex => {
                const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
                return result ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : "0, 0, 0";
            };
        style.setProperty("--background-color-page", hexToRgb(props.bg));
        style.setProperty("--glass-base-bg", `${props.glass}cc`);
        style.setProperty("--glass-base-bg-darker", `${props.bg}f2`);
        style.setProperty("--glass-highlight-bg", `${props.accent}26`);
        style.setProperty("--primary-text-color", props.textPrimary);
        style.setProperty("--secondary-text-color", props.textSecondary);
        style.setProperty("--muted-text-color", `${props.textSecondary}80`);
        style.setProperty("--border-color", `${props.border}40`);
        style.setProperty("--border-color-strong", props.border);
        style.setProperty("--border-color-subtle", `${props.border}1a`);
        style.setProperty("--primary-accent", props.accent);
        style.setProperty("--button-primary-bg", props.accent);
        const isLight = hex => ((parseInt(hex.substr(1, 2), 16) * 299) + (parseInt(hex.substr(3, 2), 16) * 587) + (parseInt(hex.substr(5, 2), 16) * 114)) / 1000 > 155;
        style.setProperty("--button-primary-text", isLight(props.accent) ? "#000000" : "#ffffff");
    } else {
        html.removeAttribute("style");
        html.setAttribute("data-theme", theme);
        if (localStorage) localStorage.setItem("vyla_theme_cached", theme);
    }
    requestAnimationFrame(() => {
        try {
            const htmlNode = document.documentElement;
            if (!htmlNode) return;
            const metaColor = getComputedStyle(htmlNode).getPropertyValue("--background-color-page").trim(),
                metaTag = document.querySelector('meta[name="theme-color"]');
            if (metaTag && metaColor) metaTag.setAttribute("content", metaColor.startsWith("#") || metaColor.startsWith("rgb") || metaColor.startsWith("hsl") ? metaColor : `rgb(${metaColor})`);
        } catch (e) { }
    });
}

function applyUserSettings() {
    requestAnimationFrame(() => {
        const initialStyle = document.getElementById("initial-hero-state");
        if (initialStyle) initialStyle.remove();
        const get = window.auth.getSetting,
            config = {
                carousel: get("vyla_carousel_enabled", !0),
                textTitles: get("vyla_text_titles", !1),
                trailer: get(STORAGE_KEY_TRAILER_BACKGROUND, !1),
                source: get(STORAGE_KEY_PLAYER_SOURCE, PLAYER_SOURCES_CONFIG[0].id),
                theme: get("vyla_theme", "default"),
                reducedMotion: get("vyla_reduced_motion", !1),
                density: get("vyla_grid_density", "normal"),
                feeds: get("vyla_show_home_feeds", !0),
                hideHistory: get("vyla_hide_continue_watching", !1),
                fontSize: get("vyla_font_size", 14.5),
                openDyslexic: get("vyla_opendyslexic", !1),
                blurIntensity: get("vyla_blur_intensity", 1),
                fontFamily: get("vyla_font_family", "system"),
                highContrast: get("vyla_high_contrast", !1),
                incognito: get("vyla_incognito", !1),
                language: get("vyla_language", "en")
            },
            heroTypeSelect = document.getElementById("setting-hero-type");
        if (heroTypeSelect) {
            heroTypeSelect.value = window.auth.getSetting("vyla_hero_content_type", "trending");
            heroTypeSelect.addEventListener("change", e => {
                window.handleSettingChange("vyla_hero_content_type", e.target.value);
                const c = getHomePageCarousel();
                if (c && typeof c.init === "function") c.init("movie");
                else loadHomePageContent();
            });
        }
        applyTheme(config.theme);
        currentPlayerSource = config.source;
        updateIncognitoBanner(config.incognito);
        const langSelect = document.getElementById("setting-language-select");
        if (langSelect) langSelect.value = config.language;
        const googleCombo = document.querySelector(".goog-te-combo");
        if (googleCombo && config.language && googleCombo.value !== config.language) {
            googleCombo.value = config.language;
            googleCombo.dispatchEvent(new Event("change"));
        }
        const body = document.body,
            html = document.documentElement;
        body.classList.toggle("reduce-motion", config.reducedMotion);
        body.classList.toggle("opendyslexic", config.openDyslexic);
        body.classList.toggle("text-titles-only", config.textTitles);
        body.classList.toggle("high-contrast", config.highContrast);
        html.setAttribute("data-density", config.density);
        html.style.setProperty("--base-font-size", `${config.fontSize}px`);
        const fontMap = {
            system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
            inter: '"Inter", sans-serif',
            lato: '"Lato", sans-serif',
            montserrat: '"Montserrat", sans-serif',
            opensans: '"Open Sans", sans-serif',
            poppins: '"Poppins", sans-serif',
            raleway: '"Raleway", sans-serif',
            nunito: '"Nunito", sans-serif',
            ubuntu: '"Ubuntu", sans-serif',
            playfair: '"Playfair Display", serif',
            merriweather: '"Merriweather", serif'
        };
        html.style.setProperty("--base-font-family", fontMap[config.fontFamily] || fontMap.system);
        const blurValue = config.blurIntensity;
        html.style.setProperty("--glass-blur", `${blurValue <= 1 ? blurValue * 5 : 5 + Math.pow(blurValue - 1, 2) * 15}px`);
        const elements = {
            heroBanner: document.getElementById("homePageHeroBanner"),
            minimalContainer: document.getElementById("minimal-hero-container"),
            carouselContent: document.querySelector(".hero-banner-content"),
            carouselBg: document.querySelector(".hero-banner-background"),
            heroNav: document.getElementById("heroCarouselNav"),
            prevBtn: document.getElementById("heroPrevBtn"),
            nextBtn: document.getElementById("heroNextBtn"),
            navContainer: document.querySelector(".nav-search-container"),
            homeTabs: document.getElementById("home-tabs"),
            hiddenFeedPlaceholder: document.getElementById("home-hidden-feed-placeholder"),
            historySection: document.getElementById("history-section"),
            trailerBtns: document.querySelectorAll(".hero-trailer-toggle-btn, #overlay-trailer-toggle-btn, #setting-trailer-toggle")
        };
        if (elements.minimalContainer) {
            if (!config.carousel) {
                const existingCarousel = getHomePageCarousel();
                if (existingCarousel && typeof existingCarousel.destroy === "function") existingCarousel.destroy();
                setHomePageCarousel(null);
                document.body.classList.add("minimal-mode-active");
                elements.minimalContainer.classList.remove("hidden");
                elements.minimalContainer.classList.add("active");
                loadMinimalHero();
                if (elements.carouselContent) elements.carouselContent.classList.add("hidden");
                if (elements.carouselBg) elements.carouselBg.classList.add("hidden");
                if (elements.heroNav) elements.heroNav.classList.add("hidden");
                if (elements.prevBtn) elements.prevBtn.classList.add("hidden");
                if (elements.nextBtn) elements.nextBtn.classList.add("hidden");
                if (elements.heroBanner) elements.heroBanner.classList.add("minimal-active");
                setupHeroSearchLogic();
            } else {
                document.body.classList.remove("minimal-mode-active");
                elements.minimalContainer.classList.remove("active");
                elements.minimalContainer.classList.add("hidden");
                cleanupParticles();
                if (elements.carouselContent) elements.carouselContent.classList.remove("hidden");
                if (elements.carouselBg) elements.carouselBg.classList.remove("hidden");
                if (elements.heroNav) elements.heroNav.classList.remove("hidden");
                if (elements.prevBtn) elements.prevBtn.classList.remove("hidden");
                if (elements.nextBtn) elements.nextBtn.classList.remove("hidden");
                const existingCarousel = getHomePageCarousel();
                if (existingCarousel && typeof existingCarousel.resume === "function") {
                    existingCarousel.resume();
                    existingCarousel.renderSlide(existingCarousel.currentIndex);
                } else if (document.body.dataset.pageContext === "home") loadHomePageContent();
                if (elements.heroBanner) elements.heroBanner.classList.remove("minimal-active");
                if (elements.navContainer) elements.navContainer.classList.remove("faded-out");
            }
        }
        const isHome = body.dataset.pageContext === "home",
            isSearch = document.getElementById("inline-search-view")?.classList.contains("hidden") === !1;
        if (isHome && !isSearch) {
            if (config.feeds) {
                if (elements.hiddenFeedPlaceholder) {
                    elements.hiddenFeedPlaceholder.classList.add("hidden");
                    elements.hiddenFeedPlaceholder.style.display = "none";
                }
                if (elements.homeTabs) elements.homeTabs.classList.remove("hidden");
                const activeTab = document.querySelector(".tab-link.active") || document.querySelector('.tab-link[data-tab="discover"]');
                if (activeTab) {
                    const content = document.getElementById(activeTab.dataset.tab + "-content");
                    if (content) {
                        content.classList.remove("hidden");
                        content.classList.add("active");
                    }
                }
            } else {
                if (elements.homeTabs) elements.homeTabs.classList.add("hidden");
                document.querySelectorAll(".tab-content").forEach(el => {
                    el.classList.add("hidden");
                    el.classList.remove("active");
                });
                if (elements.hiddenFeedPlaceholder) {
                    elements.hiddenFeedPlaceholder.classList.remove("hidden");
                    elements.hiddenFeedPlaceholder.style.setProperty("display", "flex", "important");
                }
            }
        }
        if (isHome && elements.historySection) {
            if (config.hideHistory) elements.historySection.classList.add("hidden");
            else renderHistoryRow();
        }
        elements.trailerBtns.forEach(btn => {
            btn.style.display = "flex";
            btn.classList.toggle("active", config.trailer);
            btn.onclick = () => window.handleSettingChange("vylaTrailerBackground", !window.auth.getSetting("vylaTrailerBackground", !1));
        });
    });
}
window.addEventListener("message", event => {
    if (!auth.currentUser || window.auth.getSetting("vyla_incognito", !1)) return;
    const trustedOrigins = ["https://vidlink.pro", "https://player.videasy.net", "https://vidsrc.cc"];
    if (!trustedOrigins.includes(event.origin)) return;
    let data;
    try {
        data = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
    } catch {
        return;
    }
    if (!data || (!data.type && !data.id)) return;
    const watchProgress = auth.currentUser.watchProgress || {};
    let contentId, contentType, title, season, episode, currentTime, duration, posterPath = null,
        shouldSync = !1;
    if (event.origin === "https://vidlink.pro" || event.origin === "https://vidsrc.cc") {
        if (data.type === "PLAYER_EVENT" && data.data?.event === "timeupdate" && data.data.tmdbId) {
            const eventData = data.data;
            contentId = String(eventData.tmdbId);
            contentType = eventData.mediaType;
            season = eventData.season;
            episode = eventData.episode;
            currentTime = eventData.currentTime;
            duration = eventData.duration;
            shouldSync = !0;
        }
    } else if (event.origin === "https://player.videasy.net") {
        if (data.id) {
            contentId = String(data.id);
            contentType = data.type;
            season = data.season;
            episode = data.episode;
            currentTime = data.timestamp;
            duration = data.duration;
            shouldSync = !0;
        }
    }
    if (shouldSync && contentId) {
        contentType = contentType || watchProgress[contentId]?.type || (String(contentId) === currentPlayerState.id ? currentPlayerState.type : null);
        if (!contentType) return;
        title = watchProgress[contentId]?.title || (String(contentId) === currentPlayerState.id ? currentPlayerState.title : "Played Content");
        posterPath = watchProgress[contentId]?.poster_path || (String(contentId) === currentPlayerState.id ? currentPlayerState.poster_path : null);
        const progressDataToStore = {
            id: contentId,
            type: contentType,
            title: title,
            progress: {
                time: currentTime || 0,
                duration: duration || 0
            },
            last_updated: Date.now(),
            poster_path: posterPath
        };
        if (contentType === "tv") {
            progressDataToStore.season_number = season || watchProgress[contentId]?.season_number;
            progressDataToStore.episode_number = episode || watchProgress[contentId]?.episode_number;
        }
        watchProgress[contentId] = {
            ...(watchProgress[contentId] || {}),
            ...progressDataToStore
        };
        auth.currentUser.watchProgress = watchProgress;
        const progressKey = `${contentId}-${currentTime ? Math.floor(currentTime / 30) : 0}`;
        if (_lastSyncedProgress[contentId] !== progressKey) {
            _lastSyncedProgress[contentId] = progressKey;
            watchProgress[contentId] = {
                ...(watchProgress[contentId] || {}),
                ...progressDataToStore
            };
            auth.currentUser.watchProgress = watchProgress;
            const currentProgress = progressDataToStore.progress?.time || 0,
                lastProgress = _lastSyncedProgress[contentId] || 0;
            if (Math.abs(currentProgress - lastProgress) > 30 || (currentProgress > 0 && lastProgress === 0)) {
                _lastSyncedProgress[contentId] = currentProgress;
                requestHistorySync();
            }
            if (document.body.dataset.pageContext === "home") renderHistoryRow();
        }
        if (document.body.dataset.pageContext === "home") renderHistoryRow();
    }
});

function setupHelpOverlay() {
    const helpManager = new OverlayManager({
        overlayId: "help-overlay",
        triggerBtnId: "help-btn",
        customInit: manager => {
            const overlay = manager.overlay,
                searchInput = document.getElementById("help-search-input"),
                articlesContainer = document.getElementById("help-articles-container"),
                noResultsMessage = document.getElementById("no-results-message");
            if (searchInput && articlesContainer) {
                const sections = Array.from(articlesContainer.querySelectorAll(".help-article"));
                searchInput.addEventListener("input", e => {
                    const query = e.target.value.toLowerCase().trim();
                    let hasResults = !1;
                    sections.forEach(section => {
                        const text = section.textContent.toLowerCase();
                        if (!query || text.includes(query)) {
                            section.style.display = "";
                            hasResults = !0;
                        } else section.style.display = "none";
                    });
                    if (noResultsMessage) noResultsMessage.classList.toggle("hidden", hasResults);
                });
            }
            setupOverlayScrollFade(overlay);
        }
    });
    helpManager.init();
    return helpManager;
}

function setupEventListeners() {
    document.addEventListener("click", e => {
        const target = e.target,
            overlay = target.closest("#details-overlay, #settings-overlay, #help-overlay, #feedback-survey-overlay, #login-modal-overlay, #media-preview-modal, #custom-confirm-overlay, .details-overlay, .login-modal-overlay, .media-preview-modal, .custom-confirm-overlay");
        if (overlay) {
            if (target === overlay || target.classList.contains("details-overlay-backdrop") || target.classList.contains("login-modal-backdrop")) {
                if (overlay.id === "details-overlay") closeDetailsOverlay();
                else if (overlay.id === "login-modal-overlay") {
                    const closeBtn = overlay.querySelector(".login-modal-close-btn");
                    if (closeBtn) closeBtn.click();
                } else if (overlay.id === "media-preview-modal") closeTrailerModal();
                else if (overlay.id === "custom-confirm-overlay") {
                    const cancelBtn = overlay.querySelector("#custom-confirm-cancel-btn");
                    if (cancelBtn) cancelBtn.click();
                } else {
                    const backdrop = overlay.querySelector(".details-overlay-backdrop");
                    if (backdrop) backdrop.click();
                }
            }
        }
    });
    document.addEventListener("mousemove", handleGlobalMouseMove);
    document.addEventListener("mouseleave", handleGlobalMouseLeave);
    document.addEventListener("touchstart", handleGlobalMouseMove, {
        passive: !0
    });
    document.addEventListener("touchmove", handleGlobalMouseMove, {
        passive: !0
    });
    document.addEventListener("touchend", handleGlobalMouseLeave);
    applyInteractiveBorders();
    if (viewAllBackBtn) viewAllBackBtn.addEventListener("click", e => {
        e.preventDefault();
        handleViewAllBack();
    });
    const customConfirmOverlay = document.getElementById("custom-confirm-overlay");
    if (customConfirmOverlay) customConfirmOverlay.addEventListener("click", e => {
        if (e.target === customConfirmOverlay) {
            const cancelBtn = customConfirmOverlay.querySelector("#custom-confirm-cancel-btn");
            if (cancelBtn) cancelBtn.click();
        }
    });
    if (trailerModal) trailerModal.addEventListener("click", e => {
        if (e.target === trailerModal) closeTrailerModal();
    });
    if (trailerModalClose) trailerModalClose.addEventListener("click", closeTrailerModal);
    const savedPlayerSource = window.auth.getSetting(STORAGE_KEY_PLAYER_SOURCE),
        validSource = savedPlayerSource ? PLAYER_SOURCES_CONFIG.find(s => s.id.toLowerCase() === savedPlayerSource.toLowerCase()) : null;
    if (validSource) currentPlayerSource = validSource.id;
    else {
        const defaultSource = PLAYER_SOURCES_CONFIG[0].id;
        if (savedPlayerSource) window.auth.updateSetting(STORAGE_KEY_PLAYER_SOURCE, defaultSource);
        currentPlayerSource = defaultSource;
    }
    updateAllFavoriteAndWatchLaterIcons();
    if (document.body.dataset.pageContext === "home") {
        loadPersonalizedRecommendations();
        renderFavoritesRow();
        renderWatchLaterRow();
        setupHomeTabDropdowns();
    }
    if (navbarBrandAndBack) navbarBrandAndBack.addEventListener("click", e => {
        const action = e.currentTarget.dataset.action;
        if (action === "back") {
            e.preventDefault();
            handleViewAllBack();
        } else if (window.location.pathname === "/" || window.location.pathname === "") {
            e.preventDefault();
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        }
    });
    const fullscreenMenuCloseBtn = document.getElementById("fullscreenMenuClose");
    if (fullscreenMenuCloseBtn) fullscreenMenuCloseBtn.addEventListener("click", e => {
        e.preventDefault();
        closeDropdownMenu();
    });
    const helpBtnFullscreen = document.getElementById("help-btn-fullscreen");
    if (helpBtnFullscreen) helpBtnFullscreen.addEventListener("click", e => {
        e.preventDefault();
        closeDropdownMenu();
        document.getElementById("help-btn")?.click();
    });
    const settingsBtnFullscreen = document.getElementById("settings-btn-fullscreen");
    if (settingsBtnFullscreen) settingsBtnFullscreen.addEventListener("click", e => {
        e.preventDefault();
        closeDropdownMenu();
        document.getElementById("settings-btn")?.click();
    });
    const loginSignupBtnFullscreen = document.getElementById("login-signup-btn-fullscreen");
    if (loginSignupBtnFullscreen) loginSignupBtnFullscreen.addEventListener("click", e => {
        e.preventDefault();
        closeDropdownMenu();
        document.getElementById("login-signup-btn-mobile")?.click();
        if (typeof window.auth?.showLoginModal === "function") window.auth.showLoginModal();
    });
    const logoutBtnFullscreen = document.getElementById("logout-btn-fullscreen");
    if (logoutBtnFullscreen) logoutBtnFullscreen.addEventListener("click", e => {
        e.preventDefault();
        closeDropdownMenu();
        window.auth?.logout?.();
    });
    if (hamburgerBtn && dropdownMenu) {
        closeDropdownMenu();
        let justOpened = !1;
        const openDropdownMenu = () => {
            if (dropdownMenu && hamburgerBtn) {
                dropdownMenu.classList.add("open");
                hamburgerBtn.setAttribute("aria-expanded", "true");
                const mainIcon = hamburgerBtn.querySelector(".main-icon");
                if (mainIcon) mainIcon.className = "fas fa-times main-icon";
            }
            document.body.classList.add("fullscreen-menu-open");
            justOpened = !0;
            setTimeout(() => {
                justOpened = !1;
            }, 100);
        };
        hamburgerBtn.addEventListener("click", e => {
            e.stopPropagation();
            if (dropdownMenu.classList.contains("open")) closeDropdownMenu();
            else openDropdownMenu();
        });
        if ("ontouchstart" in window) {
            let touchedCard = null;
            document.body.addEventListener("touchstart", e => {
                const card = e.target.closest(".content-card");
                if (card) {
                    touchedCard = card;
                    card.classList.add("touched");
                }
            }, {
                passive: !0
            });
            document.body.addEventListener("touchend", () => {
                if (touchedCard) {
                    touchedCard.classList.remove("touched");
                    touchedCard = null;
                }
            }, {
                passive: !0
            });
            document.body.addEventListener("touchcancel", () => {
                if (touchedCard) {
                    touchedCard.classList.remove("touched");
                    touchedCard = null;
                }
            }, {
                passive: !0
            });
        }
        if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            document.body.addEventListener("mouseover", e => {
                const card = e.target.closest(".content-card");
                if (card && !card.contains(e.relatedTarget)) card.classList.add("touched");
            });
            document.body.addEventListener("mouseout", e => {
                const card = e.target.closest(".content-card");
                if (card && !card.contains(e.relatedTarget)) card.classList.remove("touched");
            });
        }
        document.addEventListener("click", e => {
            if (justOpened) return;
            if (dropdownMenu.classList.contains("open") && !dropdownMenu.contains(e.target) && !hamburgerBtn.contains(e.target)) closeDropdownMenu();
        });
        dropdownMenu.querySelectorAll("a, button").forEach(link => {
            link.addEventListener("click", () => {
                if (link.id !== "logout-btn" && link.id !== "login-signup-btn") closeDropdownMenu();
            });
        });
    }
    document.getElementById("logout-btn")?.addEventListener("click", () => {
        window.auth.logout();
        closeDropdownMenu();
    });
    document.getElementById("login-signup-btn")?.addEventListener("click", () => {
        if (typeof window.auth.showLoginModal === "function") window.auth.showLoginModal();
        closeDropdownMenu();
    });
    document.getElementById("login-signup-btn-desktop")?.addEventListener("click", () => {
        if (typeof window.auth.showLoginModal === "function") window.auth.showLoginModal();
    });
    document.getElementById("settings-btn-desktop")?.addEventListener("click", () => {
        document.getElementById("settings-btn")?.click();
    });
    document.getElementById("logout-btn-desktop")?.addEventListener("click", () => {
        window.auth.logout();
    });
    if (footerSearchLink) footerSearchLink.addEventListener("click", e => {
        e.preventDefault();
        if (navbarInlineSearchInput) navbarInlineSearchInput.focus();
    });
    if (filmographyFilter && filmographySort) {
        filmographyFilter.addEventListener("change", () => renderFilteredFilmography());
        filmographySort.addEventListener("change", () => renderFilteredFilmography());
    }
    if (navbarInlineSearchInput) {
        let isAiModeActive = !1;
        const heroInput = document.getElementById("heroSearchInput"),
            navContainer = document.querySelector(".nav-search-container"),
            aiToggleLabel = document.createElement("label");
        aiToggleLabel.className = "toggle-switch";
        const aiToggleInput = document.createElement("input");
        aiToggleInput.type = "checkbox";
        aiToggleInput.id = "ai-mode-toggle";
        const aiToggleSlider = document.createElement("span");
        aiToggleSlider.className = "slider round";
        aiToggleLabel.appendChild(aiToggleInput);
        aiToggleLabel.appendChild(aiToggleSlider);
        aiToggleInput.addEventListener("change", e => {
            isAiModeActive = e.target.checked;
            if (navContainer) navContainer.classList.toggle("ai-mode-active", isAiModeActive);
            const newPlaceholder = isAiModeActive ? "AI Mode Activated..." : "Search for movies or TV shows...";
            navbarInlineSearchInput.placeholder = newPlaceholder;
            if (heroInput) heroInput.placeholder = newPlaceholder;
            showNotification(isAiModeActive ? "AI Mode Activated" : "AI Mode Deactivated", isAiModeActive ? "success" : "info", 2000);
        });
    }
    document.addEventListener("keydown", e => {
        if (e.key === "Escape") {
            if (castDetailsOverlay?.classList.contains("active")) closeCastDetailsOverlay();
            else if (detailsOverlay?.classList.contains("active")) closeDetailsOverlay();
            else if (document.getElementById("media-preview-modal")?.classList.contains("active")) closeTrailerModal();
            else if (dropdownMenu?.classList.contains("open")) closeDropdownMenu();
            return;
        }
        const isInputFocused = document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA";
        if (e.key === "/" && !isInputFocused) {
            const overlayActive = document.querySelector(".details-overlay.active, .login-modal-overlay.active, .media-preview-overlay.active"),
                navbarInlineSearchInput = document.getElementById("navbarInlineSearchInput"),
                navbarInlineSearch = document.getElementById("navbarInlineSearch"),
                mainNavbar = document.getElementById("mainNavbar");
            if (!overlayActive) {
                e.preventDefault();
                if (navbarInlineSearchInput && navbarInlineSearch && mainNavbar) {
                    mainNavbar.classList.add("navbar-search-expanded");
                    navbarInlineSearch.classList.add("active");
                    setTimeout(() => {
                        navbarInlineSearchInput.focus();
                        window.scrollTo({
                            top: 0,
                            behavior: "smooth"
                        });
                    }, 50);
                }
            }
            return;
        }
        const pageContext = document.body.dataset.pageContext;
        let activeCarousel = pageContext === "home" && homePageCarousel ? homePageCarousel : null;
        if (activeCarousel && !isInputFocused) {
            if (e.key === "ArrowRight") {
                e.preventDefault();
                activeCarousel.next();
            } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                activeCarousel.prev();
            }
        }
    });
    window.addEventListener("popstate", event => {
        const {
            pageId,
            params
        } = parsePathAndParams(), newUrl = new URL(window.location.href), hasOverlayParams = newUrl.searchParams.has("type") && newUrl.searchParams.has("id"), wasDetailsOverlayActive = detailsOverlay && detailsOverlay.classList.contains("active");
        if (hasOverlayParams) {
            if (!detailsOverlay || !detailsOverlay.classList.contains("active") || detailsOverlay.dataset.id !== newUrl.searchParams.get("id")) openDetailsOverlay(newUrl.searchParams.get("type"), newUrl.searchParams.get("id"), newUrl.searchParams.get("s"), newUrl.searchParams.get("e"), !0);
            if (detailsOverlayBack) detailsOverlayBack.classList.toggle("hidden", !(event.state && event.state.wasOpenedFromOverlay));
        } else if (wasDetailsOverlayActive && !hasOverlayParams) _performCloseOverlay(!1);
        else {
            if (pageId !== document.body.dataset.pageContext) window.location.reload();
            else loadPageContent(pageId, params);
        }
        if (!event.state || event.state.view !== "view-all") hideViewAllPage();
    });
    if (clearHistoryBtn) {
        clearHistoryBtn.addEventListener("click", async () => {
            const confirmed = await window.auth.showCustomConfirm({
                title: "Clear Watch History?",
                message: "This will permanently remove all of your watch history. This action cannot be undone.",
                okText: "Clear History",
                isDestructive: !0
            });
            if (confirmed) {
                if (auth.currentUser) {
                    auth.currentUser.watchProgress = {};
                    await auth.syncWatchProgress();
                }
                renderHistoryRow();
                showNotification("Watch history has been cleared.", "success");
            }
        });
    }
    let scrollRaf = null;
    window.addEventListener("scroll", () => {
        if (scrollRaf) return;
        scrollRaf = requestAnimationFrame(() => {
            scrollRaf = null;
            const scrollY = window.scrollY;
            if (scrollY === lastScrollY) return;
            lastScrollY = scrollY;
            const ratio = Math.min(scrollY / window.innerHeight, 1);
            document.body.style.setProperty("--body-after-opacity", ratio);
            const fadeOpacity = Math.min(scrollY / 900, 1);
            document.body.style.setProperty("--fade-opacity", fadeOpacity);
            const dynamicColoringEnabled = window.auth ? window.auth.getSetting("vyla_dynamic_coloring", !0) : !0;
            if (window.heroColorRgb && dynamicColoringEnabled) applyHeroColor(window.heroColorRgb);
            else if (!document.body.classList.contains("view-all-mode")) document.body.style.removeProperty("--current-body-bg");
        });
    }, {
        passive: !0
    });
    setupDetailsOverlay();
    if (detailsOverlayBack) detailsOverlayBack.addEventListener("click", () => {
        const newUrl = new URL(window.location.href);
        if (newUrl.searchParams.has("castId")) history.back();
        else handleViewAllBack();
    });
    setupViewAllButtons();
    if (homeTabs) homeTabs.addEventListener("click", handleHomeTabClick);
    setupSettingsOverlay();
    setupHeroSearchLogic();
    updateTimeBasedGreeting();
    applyUserSettings();
    setupHelpOverlay();
}
class Carousel {
    constructor(config) {
        this.pageContext = config.pageContext;
        this.elements = {
            container: config.container,
            background1: config.background,
            title: config.title,
            overview: config.overview,
            playBtn: config.playBtn,
            infoBtn: config.infoBtn,
            nav: config.nav,
            prevBtn: config.prevBtn,
            nextBtn: config.nextBtn
        };
        this.items = [];
        this.currentIndex = 0;
        this.isTransitioning = !1;
        this.intervalTime = 15000;
        this.activeBackground = 1;
        this.kenBurnsEffects = ["ken-burns-in", "ken-burns-out", "ken-burns-left", "ken-burns-right"];
        this.transitionTimeout = null;
        this.slideTimer = null;
        this.disabled = !1;
        this.isPaused = !1;
        this.slideStartTime = 0;
        this.remainingTime = 0;
        this.currentProgressAnimation = null;
        if (this.elements.background1 && !this.elements.background1._bg2Sibling) {
            this.elements.background2 = this.elements.background1.cloneNode(!0);
            this.elements.background2.id = "";
            this.elements.background1.classList.add("hero-loading");
            this.elements.background2.classList.add("hero-loading");
            const bgParent = this.elements.background1.parentNode;
            if (bgParent) bgParent.insertBefore(this.elements.background2, this.elements.background1.nextSibling);
            else if (this.elements.container) this.elements.container.appendChild(this.elements.background2);
            this.elements.background1._bg2Sibling = this.elements.background2;
            this.elements.background1.style.opacity = "1";
            this.elements.background2.style.opacity = "1";
        } else if (this.elements.background1 && this.elements.background1._bg2Sibling) this.elements.background2 = this.elements.background1._bg2Sibling;
    }
    async init(type = "movie") {
        this.setLoadingState(!0);
        try {
            this.items = await this.fetchCarouselItems(type);
            if (this.items.length > 0) {
                this.renderNav();
                await this.renderSlide(this.currentIndex, !0);
                this.start();
                this.setupEventListeners();
            } else this.showFallback();
        } catch (error) {
            this.showFallback();
        } finally {
            this.setLoadingState(!1);
        }
    }
    setLoadingState(isLoading) {
        if (document.body.classList.contains("minimal-mode-active")) return;
        if (isLoading) {
            this.elements.title?.classList.add("loading-state");
            this.elements.overview?.classList.add("loading-state");
            document.getElementById("heroPosterContainer")?.classList.add("loading-state");
            this.elements.prevBtn?.classList.add("skeleton-loading");
            this.elements.nextBtn?.classList.add("skeleton-loading");
            if (this.elements.title) this.elements.title.innerHTML = "";
            if (this.elements.overview) this.elements.overview.innerHTML = "";
        } else {
            this.elements.title?.classList.remove("loading-state");
            this.elements.overview?.classList.remove("loading-state");
            document.getElementById("heroPosterContainer")?.classList.remove("loading-state");
            this.elements.prevBtn?.classList.remove("skeleton-loading");
            this.elements.nextBtn?.classList.remove("skeleton-loading");
        }
    }
    showFallback() {
        if (this.elements.background1) {
            this.elements.background1.style.backgroundImage = `url('${DEFAULT_HERO_IMAGE_PATH}')`;
            this.elements.background1.style.opacity = "1";
        }
        if (this.elements.title) this.elements.title.innerHTML = "Welcome to Vyla";
        if (this.elements.overview) this.elements.overview.innerHTML = "Explore an endless universe of movies and TV shows.";
        this.elements.playBtn?.classList.add("hidden");
        if (this.elements.infoBtn) {
            this.elements.infoBtn.classList.remove("hidden");
            this.elements.infoBtn.innerHTML = '<i class="fas fa-search"></i> Explore Now';
            this.elements.infoBtn.onclick = () => {
                if (navbarInlineSearchInput) navbarInlineSearchInput.focus();
            };
        }
    }
    renderNav() {
        if (!this.elements.nav) return;
        if (this.items.length <= 1) {
            this.elements.nav.style.display = "none";
            return;
        }
        this.elements.nav.innerHTML = "";
        this.elements.nav.style.display = "flex";
        this.items.forEach((_, index) => {
            const dot = document.createElement("div");
            dot.className = "hero-carousel-dot";
            dot.addEventListener("click", () => this.goTo(index));
            this.elements.nav.appendChild(dot);
        });
    }
    async fetchCarouselItems(type = "movie") {
        const heroType = window.auth ? window.auth.getSetting("vyla_hero_content_type", "trending") : "trending";
        let endpoint = "/trending/all/day",
            params = {};
        const cacheKey = `vyla_cache_hero_pool_${heroType}`;
        switch (heroType) {
            case "movies_popular":
                endpoint = "/movie/popular";
                break;
            case "tv_popular":
                endpoint = "/tv/popular";
                break;
            case "action":
                endpoint = "/discover/movie";
                params = {
                    with_genres: "28",
                    sort_by: "popularity.desc"
                };
                break;
            case "horror":
                endpoint = "/discover/movie";
                params = {
                    with_genres: "27",
                    sort_by: "popularity.desc"
                };
                break;
            case "comedy":
                endpoint = "/discover/movie";
                params = {
                    with_genres: "35",
                    sort_by: "popularity.desc"
                };
                break;
            case "anime":
                endpoint = "/discover/tv";
                params = {
                    with_genres: "16",
                    sort_by: "popularity.desc",
                    with_keywords: "210024|287501"
                };
                break;
            case "scifi":
                endpoint = "/discover/movie";
                params = {
                    with_genres: "878",
                    sort_by: "popularity.desc"
                };
                break;
            default:
                endpoint = "/trending/all/day";
        }
        const data = await fetchAndCache(cacheKey, () => fetchFromTMDB(endpoint, params), 30);
        if (!data?.results?.length) return [];
        const potentialItems = data.results.filter(item => item.backdrop_path).slice(0, 10);
        return Promise.all(potentialItems.map(async item => {
            const itemType = determineContentType(item) || (heroType.includes("tv") || heroType === "anime" ? "tv" : "movie");
            return {
                id: item.id,
                type: itemType,
                title: item.title || item.name,
                overview: item.overview,
                backdrop_path: item.backdrop_path,
                poster_path: item.poster_path,
                logo_object: await getLogoPathForItem(itemType, item.id),
                hero_trailer_key: await getTrailerKeyForItem(itemType, item.id)
            };
        }));
    }

    async renderSlide(index, isInitialLoad = !1) {
        clearTimeout(this.transitionTimeout);
        this.clearTimer();
        this.isTransitioning = !0;
        const item = this.items[index];
        if (isInitialLoad && item?.backdrop_path) {
            const preloadLink = document.createElement("link");
            preloadLink.rel = "preload";
            preloadLink.as = "image";
            preloadLink.href = getImagePath(item.backdrop_path, "l");
            document.head.appendChild(preloadLink);
        }
        if (!item) {
            this.isTransitioning = !1;
            return;
        }
        this.currentItem = item;
        const [bg1, bg2] = [this.elements.background1, this.elements.background2];
        if (!bg1 || !bg2) return;
        const currentBg = this.activeBackground === 1 ? bg1 : bg2,
            nextBg = this.activeBackground === 1 ? bg2 : bg1,
            oldVideo = nextBg.querySelector("iframe.hero-video-background");
        if (oldVideo) {
            if (oldVideo._cleanup) oldVideo._cleanup();
            else {
                oldVideo.src = "";
                oldVideo.remove();
            }
        }
        this.kenBurnsEffects.forEach(effect => nextBg.classList.remove(effect));
        nextBg.classList.add("hero-loading");
        if (!isInitialLoad) {
            this.elements.title?.classList.remove("active");
            this.elements.overview?.classList.remove("active");
        }
        if (parseFloat(window.getComputedStyle(currentBg).opacity) === 0) this.kenBurnsEffects.forEach(effect => currentBg.classList.remove(effect));
        nextBg.classList.add(this.kenBurnsEffects[Math.floor(Math.random() * this.kenBurnsEffects.length)]);
        updateHeroBannerDisplay({
            ...getHeroConfigForPage(this.pageContext),
            background: nextBg
        }, item);
        const imgPath = getImagePath(item.backdrop_path, "l");
        if (imgPath && (window.auth?.getSetting("vyla_dynamic_coloring", !0) ?? !0)) extractDominantColor(imgPath).then(colors => {
            if (colors?.primary) applyHeroColor(colors.primary);
        });
        else applyHeroColor(null);
        this.updateNavDots(index);
        nextBg.style.transition = isInitialLoad ? "none" : "opacity 1.5s ease-in-out";
        currentBg.style.transition = "opacity 1.5s ease-in-out";
        nextBg.style.opacity = "1";
        if (!isInitialLoad) currentBg.style.opacity = "0";
        this.elements.title?.classList.add("active");
        this.elements.overview?.classList.add("active");
        this.transitionTimeout = setTimeout(() => {
            const oldV = currentBg.querySelector("iframe.hero-video-background");
            if (oldV) {
                if (oldV._cleanup) oldV._cleanup();
                else {
                    oldV.src = "";
                    oldV.remove();
                }
            }
            currentBg.style.backgroundImage = "none";
            this.kenBurnsEffects.forEach(effect => currentBg.classList.remove(effect));
            this.isTransitioning = !1;
        }, 1500);
        this.activeBackground = this.activeBackground === 1 ? 2 : 1;
        if (!this.isPaused && this.items.length > 1) this.startTimer(this.intervalTime);
    }
    startTimer(duration) {
        this.clearTimer();
        this.slideStartTime = Date.now();
        this.remainingTime = duration;
        this.slideTimer = setTimeout(() => this.next(), duration);
    }
    clearTimer() {
        if (this.slideTimer) {
            clearTimeout(this.slideTimer);
            this.slideTimer = null;
        }
    }
    updateNavDots(index) {
        if (!this.elements.nav || this.items.length === 0) return;
        const dots = this.elements.nav.querySelectorAll(".hero-carousel-dot"),
            totalItems = this.items.length;
        if (this.currentProgressAnimation) {
            this.currentProgressAnimation.cancel();
            this.currentProgressAnimation = null;
        }
        dots.forEach(dot => {
            dot.classList.remove("active", "adjacent", "visible");
            dot.style.order = "0";
            dot.style.animationPlayState = "running";
            dot.querySelectorAll(".progress-bar").forEach(bar => bar.remove());
        });
        for (let i = 0; i < 5; i++) {
            const dot = dots[(index - 2 + i + totalItems) % totalItems];
            if (dot) {
                dot.style.order = i + 1;
                dot.classList.add("visible");
                if (i === 2) dot.classList.add("active");
                else if (i === 1 || i === 3) dot.classList.add("adjacent");
            }
        }
        const activeDot = dots[index];
        if (activeDot) {
            const progressBar = document.createElement("div");
            progressBar.className = "progress-bar";
            activeDot.appendChild(progressBar);
            this.currentProgressAnimation = progressBar.animate([{
                width: "0%"
            }, {
                width: "100%"
            }], {
                duration: this.intervalTime,
                easing: "linear",
                fill: "forwards"
            });
            if (this.isPaused) this.currentProgressAnimation.pause();
        }
    }
    next() {
        if (!this.disabled) this.goTo((this.currentIndex + 1) % this.items.length);
    }
    prev() {
        if (!this.disabled) this.goTo((this.currentIndex - 1 + this.items.length) % this.items.length);
    }
    async goTo(index) {
        if (index === this.currentIndex) return;
        this.clearTimer();
        this.currentIndex = index;
        await this.renderSlide(index);
    }
    start() {
        if (this.items.length > 1) this.renderSlide(this.currentIndex);
    }
    pause() {
        this.isPaused = !0;
        this.clearTimer();
        if (this.slideStartTime > 0) this.remainingTime = Math.max(0, this.intervalTime - (Date.now() - this.slideStartTime));
        if (this.currentProgressAnimation) this.currentProgressAnimation.pause();
        if (this.elements.nav) this.elements.nav.querySelectorAll(".hero-carousel-dot.active").forEach(dot => {
            dot.style.animationPlayState = "paused";
            const pb = dot.querySelector(".progress-bar");
            if (pb) pb.style.animationPlayState = "paused";
        });
    }
    resume() {
        if (!this.isPaused || this.disabled) return;
        this.isPaused = !1;
        if (this.currentProgressAnimation) this.currentProgressAnimation.play();
        if (this.elements.nav) this.elements.nav.querySelectorAll(".hero-carousel-dot.active").forEach(dot => {
            dot.style.animationPlayState = "running";
            const pb = dot.querySelector(".progress-bar");
            if (pb) pb.style.animationPlayState = "running";
        });
        if (this.remainingTime > 0) this.startTimer(this.remainingTime);
        else this.next();
    }
    destroy() {
        this.pause();
        if (this.currentProgressAnimation) {
            this.currentProgressAnimation.cancel();
            this.currentProgressAnimation = null;
        }
        if (this.transitionTimeout) {
            clearTimeout(this.transitionTimeout);
            this.transitionTimeout = null;
        }
        [this.elements.background1, this.elements.background2].forEach(bg => {
            if (!bg) return;
            const iframe = bg.querySelector("iframe.hero-video-background");
            if (iframe) {
                if (iframe._cleanup) iframe._cleanup();
                else {
                    iframe.src = "";
                    iframe.remove();
                }
            }
        });
        this.disabled = !0;
    }
    setupEventListeners() {
        this.elements.prevBtn?.addEventListener("click", () => this.prev());
        this.elements.nextBtn?.addEventListener("click", () => this.next());
        let startX;
        if (this.elements.container) {
            this.elements.container.addEventListener("touchstart", e => {
                startX = e.touches[0].clientX;
            }, {
                passive: !0
            });
            this.elements.container.addEventListener("touchend", e => {
                if (this.disabled || !startX) return;
                const endX = e.changedTouches[0].clientX;
                if (startX - endX > 50) this.next();
                else if (endX - startX > 50) this.prev();
            });
        }
    }
}

function getHomePageCarousel() {
    return homePageCarousel && typeof homePageCarousel.init === "function" ? homePageCarousel : null;
}

function setHomePageCarousel(instance) {
    homePageCarousel = instance;
    window.homePageCarousel = instance;
}
async function createAndInitCarousel(config) {
    const existing = getHomePageCarousel();
    if (existing) existing.destroy();
    const carousel = new Carousel(config);
    setHomePageCarousel(carousel);
    await carousel.init("movie");
    return carousel;
}

function setupGenericScroller(wrapperSelector) {
    const wrapper = document.querySelector(wrapperSelector);
    if (!wrapper) return;
    const grid = wrapper.querySelector(".scroller-grid"),
        prevBtn = wrapper.querySelector(".scroller-arrow.prev"),
        nextBtn = wrapper.querySelector(".scroller-arrow.next");
    if (!grid || !prevBtn || !nextBtn || grid._scrollerInit) return;
    grid._scrollerInit = !0;
    let rafId;
    const checkScrollBounds = () => {
        const scrollLeft = Math.ceil(grid.scrollLeft),
            maxScroll = grid.scrollWidth - grid.clientWidth - 1;
        prevBtn.disabled = scrollLeft <= 0;
        nextBtn.disabled = scrollLeft >= maxScroll;
        wrapper.classList.toggle("scrolled-to-start", scrollLeft <= 0);
        wrapper.classList.toggle("scrolled-to-end", scrollLeft >= maxScroll);
        rafId = null;
    };
    prevBtn.addEventListener("click", () => grid.scrollBy({
        left: -grid.clientWidth * .8,
        behavior: "smooth"
    }));
    nextBtn.addEventListener("click", () => grid.scrollBy({
        left: grid.clientWidth * .8,
        behavior: "smooth"
    }));
    if (grid._resizeObserver) {
        grid._resizeObserver.disconnect();
        grid._resizeObserver = null;
    }
    const observer = new ResizeObserver(() => {
        if (!rafId) rafId = requestAnimationFrame(checkScrollBounds);
    });
    observer.observe(grid);
    grid._resizeObserver = observer;
    grid.addEventListener("scroll", () => {
        if (!rafId) rafId = requestAnimationFrame(checkScrollBounds);
    }, {
        passive: !0
    });
    const mo = new MutationObserver(() => {
        if (!document.contains(grid)) {
            observer.disconnect();
            mo.disconnect();
        }
    });
    mo.observe(document.body, {
        childList: !0,
        subtree: !1
    });
    setTimeout(checkScrollBounds, 100);
}

function loadOverlaySeasonsAndEpisodes(tvId, tvTitle, seasonsData, tvPosterPath) {
    const seasonSelect = document.getElementById("overlay-season-select"),
        seasonDisplayText = document.getElementById("season-select-text");
    if (!seasonSelect || !seasonDisplayText) return;
    if (overlayEpisodesGrid._episodeClickListener) {
        overlayEpisodesGrid.removeEventListener("click", overlayEpisodesGrid._episodeClickListener);
        overlayEpisodesGrid._episodeClickListener = null;
    }
    seasonSelect.innerHTML = "";
    overlayEpisodesGrid.innerHTML = "";
    const playableSeasons = (seasonsData || []).filter(s => s.episode_count > 0 && s.season_number >= 0).sort((a, b) => a.season_number - b.season_number);
    if (playableSeasons.length === 0) {
        overlayEpisodesSection.classList.add("hidden");
        return;
    }
    overlayEpisodesSection.classList.remove("hidden");
    playableSeasons.forEach(s => {
        const option = document.createElement("option");
        option.value = s.season_number;
        option.textContent = s.name || `Season ${s.season_number}`;
        seasonSelect.appendChild(option);
    });
    const updateSeasonDisplay = () => {
        const selectedOption = seasonSelect.options[seasonSelect.selectedIndex];
        if (selectedOption) seasonDisplayText.textContent = selectedOption.textContent;
    };
    const loadEpisodes = async seasonNumber => {
        renderEpisodeSkeleton(overlayEpisodesGrid);
        const data = await fetchAndCache(`vyla_cache_season_${tvId}_${seasonNumber}`, () => fetchFromTMDB(`/tv/${tvId}/season/${seasonNumber}`), 1440);
        overlayEpisodesGrid.innerHTML = "";
        if (data?.episodes?.length > 0) {
            data.episodes.forEach(ep => {
                const card = document.createElement("div");
                card.className = "content-card";
                card.dataset.type = "tv";
                card.dataset.id = tvId;
                card.dataset.title = tvTitle;
                card.dataset.season = seasonNumber;
                card.dataset.episode = ep.episode_number;
                card.dataset.poster = tvPosterPath || "";
                const titleText = `${ep.name || "Episode " + ep.episode_number}`,
                    poster = getImagePath(ep.still_path, "s") || LOCAL_SVG_PLACEHOLDER_EPISODE;
                card.innerHTML = `<div class="card-link"><div class="episode-number-badge">E${ep.episode_number}</div><img class="content-card-poster" src="${poster}" alt="${escapeHTML(titleText)}" onerror="this.onerror=null;this.src='${LOCAL_SVG_PLACEHOLDER_EPISODE}';"><h4 class="episode-title-overlay">${escapeHTML(titleText)}</h4></div>`;
                overlayEpisodesGrid.appendChild(card);
            });
        } else overlayEpisodesGrid.innerHTML = '<div class="empty-state"><p class="empty-state-title">No Episodes Found</p><p class="empty-state-subtitle">There are no episodes listed for this season.</p></div>';
    };
    const seasonSelectButton = document.getElementById("season-select-button");
    if (seasonSelectButton && !seasonSelectButton._clickInit) {
        seasonSelectButton._clickInit = !0;
        seasonSelectButton.addEventListener("click", e => {
            e.preventDefault();
            e.stopPropagation();
            seasonSelect.focus();
            seasonSelect.click();
        });
    }
    seasonSelect.onchange = () => {
        updateSeasonDisplay();
        loadEpisodes(seasonSelect.value);
    };
    updateSeasonDisplay();
    loadEpisodes(seasonSelect.value);
    const handleEpisodeClick = e => {
        const cardLink = e.target.closest(".card-link");
        if (!cardLink) return;
        const card = cardLink.closest(".content-card");
        if (!card) return;
        e.preventDefault();
        e.stopPropagation();
        const clickedTvId = card.dataset.id,
            clickedTvTitle = card.dataset.title,
            clickedSeasonNumber = parseInt(card.dataset.season),
            clickedEpisodeNumber = parseInt(card.dataset.episode),
            clickedPosterPath = card.dataset.poster;
        if (clickedTvId && clickedTvTitle && clickedSeasonNumber && clickedEpisodeNumber) openTheatreMode("tv", clickedTvId, clickedTvTitle, clickedSeasonNumber, clickedEpisodeNumber, clickedPosterPath);
    };
    overlayEpisodesGrid.addEventListener("click", handleEpisodeClick);
    overlayEpisodesGrid._episodeClickListener = handleEpisodeClick;
}

VIEW_ALL_MAPPINGS = {
    "latest-releases": {
        endpoint: "/discover/movie",
        params: {
            sort_by: "primary_release_date.desc",
            "vote_count.gte": 50
        },
        title: "Latest Releases"
    },
    "4k-releases": {
        endpoint: "/discover/movie",
        params: {
            sort_by: "popularity.desc",
            "vote_count.gte": 500,
            "vote_average.gte": 7
        },
        title: "4K Releases"
    },
    "top-rated": {
        endpoint: "/movie/top_rated",
        params: {
            region: "US"
        },
        title: "Top Rated"
    },
    "movies-on-netflix": {
        endpoint: "/discover/movie",
        params: {
            with_watch_providers: "8",
            watch_region: "US",
            sort_by: "popularity.desc"
        },
        title: "Movies on Netflix"
    },
    "action-movies": {
        endpoint: "/discover/movie",
        params: {
            with_genres: "28",
            sort_by: "popularity.desc"
        },
        title: "Action Movies"
    },
    "in-cinemas": {
        endpoint: "/movie/now_playing",
        params: {
            region: "US"
        },
        title: "In Cinemas"
    },
    "on-the-air": {
        endpoint: "/tv/on_the_air",
        params: {},
        title: "On The Air"
    },
    "most-popular": {
        endpoint: "/tv/popular",
        params: {},
        title: "Most Popular"
    },
    "shows-on-netflix": {
        endpoint: "/discover/tv",
        params: {
            with_watch_providers: "8",
            watch_region: "US",
            sort_by: "popularity.desc"
        },
        title: "Shows on Netflix"
    },
    "action-adventure": {
        endpoint: "/discover/tv",
        params: {
            with_genres: "10759",
            sort_by: "popularity.desc"
        },
        title: "Action & Adventure"
    }
};

function parsePathAndParams() {
    const path = window.location.pathname,
        search = window.location.search,
        pathSegments = path.split("/").filter(Boolean);
    let pageId = pathSegments[0] || "home";
    if (pageId === "index.html" || pathSegments.length === 0 || pageId === "movies" || pageId === "tv-shows") pageId = "home";
    const urlParams = new URLSearchParams(search);
    let extraParam = Object.fromEntries(urlParams.entries());
    if (pathSegments[0] === "search" && pathSegments[1]) {
        pageId = "home";
        extraParam.inlineSearchQuery = decodeURIComponent(pathSegments[1].replace(/\+/g, " "));
    } else if (pathSegments[0] === "search" && urlParams.get("q")) {
        pageId = "home";
        extraParam.inlineSearchQuery = urlParams.get("q");
    } else if (pathSegments[1] === "more" && pathSegments[2]) {
        pageId = "view-all";
        extraParam.slug = pathSegments[2];
        extraParam.category = pathSegments[0];
    } else if (pathSegments[1] === "all") {
        pageId = "view-all";
        extraParam.mode = "local";
        const cat = pathSegments[0].toLowerCase();
        extraParam.localCategory = cat === "watchlater" ? "watchLater" : cat;
    } else if (pathSegments[0] === "collection" && pathSegments[1] && pathSegments[2]) {
        pageId = "view-all";
        extraParam.collectionType = pathSegments[1];
        extraParam.genreId = pathSegments[2];
        if (pathSegments[3]) extraParam.title = pathSegments[3].replace(/-/g, " ").replace(/\b\w/g, l => l.toUpperCase());
        else extraParam.title = "Collection";
    }
    if (extraParam.page) extraParam.page = parseInt(extraParam.page, 10);
    if (extraParam.s) extraParam.s = parseInt(extraParam.s, 10);
    if (extraParam.e) extraParam.e = parseInt(extraParam.e, 10);
    return {
        pageId: pageId,
        params: extraParam
    };
}
async function startApp() {
    const urlParams = new URLSearchParams(window.location.search),
        deepLinkType = urlParams.get("type"),
        deepLinkId = urlParams.get("id"),
        {
            pageId: pageIdFromUrl,
            params: extraParam
        } = parsePathAndParams(),
        pageContext = document.body.dataset.pageContext;
    if (pageIdFromUrl === "view-all") await loadPageContent("view-all", extraParam);
    else if (pageContext) {
        if (extraParam.inlineSearchQuery) {
            if (navbarInlineSearchInput) navbarInlineSearchInput.value = extraParam.inlineSearchQuery;
            await loadPageContent("home", extraParam);
            handleInlineSearch(extraParam.inlineSearchQuery);
        } else await loadPageContent(pageContext, extraParam);
    }
    let mainOverlayPromise = Promise.resolve();
    if (deepLinkType && deepLinkId) mainOverlayPromise = openDetailsOverlay(deepLinkType, deepLinkId, urlParams.get("s"), urlParams.get("e"), !0);
    await mainOverlayPromise;
    const scrollPos = sessionStorage.getItem("vyla_scroll_position");
    if (scrollPos) {
        window.scrollTo(0, parseInt(scrollPos, 10));
        sessionStorage.removeItem("vyla_scroll_position");
    }
}

function createContentCard(item) {
    const card = document.createElement("div"),
        itemId = String(item.id),
        type = item.type || determineContentType(item);
    card.dataset.id = itemId;
    card.dataset.type = type;
    card.classList.add("content-card");
    const title = item.title || item.name || "Untitled",
        posterUrl = getImagePath(item.poster_path || item.backdrop_path, "s") || LOCAL_SVG_PLACEHOLDER_CARD,
        date = item.release_date || item.first_air_date,
        year = date ? new Date(date).getFullYear() : "N/A";
    card.innerHTML = `<a class="card-link" href="javascript:void(0)"><div class="card-poster-wrapper"><img class="content-card-poster" src="${posterUrl}" alt="${escapeHTML(title)}" onerror="this.src='${LOCAL_SVG_PLACEHOLDER_CARD}'"><div class="card-actions"><button class="favorite-toggle" aria-label="Add to favorites"><i class="far fa-heart"></i></button><button class="watch-later-toggle" aria-label="Add to watch later"><i class="far fa-bookmark"></i></button></div></div><div class="card-info"><h4 class="content-card-title">${escapeHTML(title)}</h4><p class="content-card-meta">${year} • ${type === "tv" ? "TV Show" : "Movie"}</p></div></a>`;
    card.querySelector(".card-link").addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        openDetailsOverlay(type, itemId);
    });
    const favoriteBtn = card.querySelector(".favorite-toggle"),
        watchLaterBtn = card.querySelector(".watch-later-toggle");
    if (favoriteBtn) favoriteBtn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        toggleSavedItem("favorites", {
            id: itemId,
            type,
            title,
            poster_path: item.poster_path
        });
    });
    if (watchLaterBtn) watchLaterBtn.addEventListener("click", e => {
        e.preventDefault();
        e.stopPropagation();
        toggleSavedItem("watchLater", {
            id: itemId,
            type,
            title,
            poster_path: item.poster_path
        });
    });
    return card;
}

function renderEpisodeSkeleton(container, count = 12) {
    if (!container) return;
    container.innerHTML = "";
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
        const wrapper = document.createElement("div");
        wrapper.className = "content-card";
        const skeleton = document.createElement("div");
        skeleton.className = "skeleton-card";
        skeleton.style.aspectRatio = "16 / 9";
        wrapper.appendChild(skeleton);
        frag.appendChild(wrapper);
    }
    container.appendChild(frag);
}

function renderContentGrid(container, results, noResultsMessage) {
    if (!container) return;
    const oldGrids = container.querySelectorAll(".scroller-grid, .search-results-grid, #overlay-overlay-grid");
    oldGrids.forEach(g => {
        if (g._resizeObserver) {
            g._resizeObserver.disconnect();
            g._resizeObserver = null;
        }
    });
    if (container._resizeObserver) {
        container._resizeObserver.disconnect();
        container._resizeObserver = null;
    }
    if (!results || results.length === 0) {
        container.innerHTML = `<div class="empty-state" style="grid-column: 1 / -1;"><p class="empty-state-title">${noResultsMessage}</p></div>`;
        return;
    }
    container.classList.remove("autoscroll-enabled");
    container.innerHTML = "";
    const fragment = document.createDocumentFragment(),
        useBackdropForThumbnails = window.auth ? window.auth.getSetting("vyla_use_backdrop_thumbnails", !1) : !1;
    results.forEach(item => {
        let itemForCard = {
            ...item
        };
        if (useBackdropForThumbnails) itemForCard.poster_path = item.backdrop_path || item.poster_path;
        const type = determineContentType(itemForCard).toLowerCase(),
            itemId = itemForCard.id;
        if (typeof itemId !== "undefined" && itemId !== null && (type === "movie" || type === "tv")) {
            if (itemForCard.media_type !== "person" && (itemForCard.title || itemForCard.name) && (itemForCard.poster_path || itemForCard.backdrop_path)) {
                const cardElement = createContentCard(itemForCard);
                if (cardElement) fragment.appendChild(cardElement);
            }
        }
    });
    container.appendChild(fragment);
    if (window.auth && window.auth.currentUser) updateAllFavoriteAndWatchLaterIcons();
}

function setupContentRowScrollers() {
    document.querySelectorAll("#home-page .content-row-wrapper").forEach(wrapper => {
        const grid = wrapper.querySelector(".search-results-grid");
        if (!grid || wrapper.dataset.scrollerInit) return;
        wrapper.dataset.scrollerInit = "true";
        const prevBtn = document.createElement("button");
        prevBtn.className = "scroller-arrow prev";
        prevBtn.setAttribute("aria-label", "Scroll left");
        prevBtn.innerHTML = '<i class="fas fa-chevron-left"></i>';
        const nextBtn = document.createElement("button");
        nextBtn.className = "scroller-arrow next";
        nextBtn.setAttribute("aria-label", "Scroll right");
        nextBtn.innerHTML = '<i class="fas fa-chevron-right"></i>';
        wrapper.appendChild(prevBtn);
        wrapper.appendChild(nextBtn);
        const checkScrollBounds = () => {
            const scrollLeft = Math.ceil(grid.scrollLeft),
                scrollWidth = grid.scrollWidth,
                clientWidth = grid.clientWidth;
            prevBtn.disabled = scrollLeft <= 0;
            nextBtn.disabled = scrollLeft >= (scrollWidth - clientWidth - 1);
        };
        prevBtn.addEventListener("click", () => grid.scrollBy({
            left: -grid.clientWidth * .8,
            behavior: "smooth"
        }));
        nextBtn.addEventListener("click", () => grid.scrollBy({
            left: grid.clientWidth * .8,
            behavior: "smooth"
        }));
        grid.addEventListener("scroll", checkScrollBounds, {
            passive: !0
        });
        if (grid._resizeObserver) grid._resizeObserver.disconnect();
        const observer = new ResizeObserver(() => requestAnimationFrame(checkScrollBounds));
        observer.observe(grid);
        grid._resizeObserver = observer;
        checkScrollBounds();
    });
}

function updateAllFavoriteAndWatchLaterIcons() {
    if (!auth.currentUser) return;
    const favoritesList = auth.currentUser.favorites || [],
        watchLaterList = auth.currentUser.watchLater || [],
        isFavorite = (type, id) => favoritesList.some(f => String(f.id) === String(id) && f.type === type),
        isWatchLater = (type, id) => watchLaterList.some(wl => String(wl.id) === String(id) && wl.type === type);
    document.querySelectorAll(".content-card[data-id][data-type]").forEach(card => {
        const id = card.dataset.id,
            type = card.dataset.type;
        if (!id || !type) return;
        const favIcon = card.querySelector(".favorite-toggle i"),
            wlIcon = card.querySelector(".watch-later-toggle i");
        if (favIcon) {
            const shouldBeFas = isFavorite(type, id),
                currentClass = favIcon.classList.contains("fas") ? "fas" : "far";
            if ((shouldBeFas && currentClass === "far") || (!shouldBeFas && currentClass === "fas")) favIcon.className = shouldBeFas ? "fas fa-heart" : "far fa-heart";
        }
        if (wlIcon) {
            const shouldBeFas = isWatchLater(type, id),
                currentClass = wlIcon.classList.contains("fas") ? "fas" : "far";
            if ((shouldBeFas && currentClass === "far") || (!shouldBeFas && currentClass === "fas")) wlIcon.className = shouldBeFas ? "fas fa-bookmark" : "far fa-bookmark";
        }
    });
    if (detailsOverlay && detailsOverlay.classList.contains("active")) {
        const id = detailsOverlay.dataset.id,
            type = detailsOverlay.dataset.type;
        if (id && type) {
            if (overlayFavoriteBtn) overlayFavoriteBtn.querySelector("i").className = isFavorite(type, id) ? "fas fa-heart" : "far fa-heart";
            if (overlayWatchLaterBtn) overlayWatchLaterBtn.querySelector("i").className = isWatchLater(type, id) ? "fas fa-bookmark" : "far fa-bookmark";
        }
    }
}
let isToggling = !1;
async function toggleSavedItem(storageType, item) {
    isToggling = !0;
    try {
        if (!window.auth || !window.auth.currentUser) {
            showNotification("Authentication required.", "info");
            return;
        }
        const list = storageType === "favorites" ? window.auth.currentUser.favorites : window.auth.currentUser.watchLater,
            listName = storageType === "favorites" ? "Favorites" : "Watchlist",
            standardizedItem = {
                id: String(item.id),
                type: (item.type || item.media_type || (item.first_air_date ? "tv" : "movie")).toLowerCase(),
                title: item.title || item.name || "Untitled Item",
                poster_path: item.poster_path || null,
                release_date: item.release_date || item.first_air_date || null
            };
        if (!Array.isArray(list)) {
            showNotification("An internal error occurred. Please try again.", "error");
            return Promise.reject(new Error(`User's ${storageType} list is not an array.`));
        }
        const existingIndex = list.findIndex(i => String(i.id) === standardizedItem.id && i.type === standardizedItem.type);
        if (existingIndex > -1) {
            list.splice(existingIndex, 1);
            showNotification(`"${standardizedItem.title}" removed from ${listName}.`, "remove");
        } else {
            list.push({
                ...standardizedItem,
                dateAdded: Date.now()
            });
            showNotification(`"${standardizedItem.title}" added to ${listName}.`, "add");
        }
        await window.auth.syncUserLists(!0);
        updateAllFavoriteAndWatchLaterIcons();
        const pageContext = document.body.dataset.pageContext;
        if (pageContext === "favorites") renderFavoritesRow();
        else if (pageContext === "watch-later") renderWatchLaterRow();
        else if (pageContext === "home") {
            renderFavoritesRow();
            renderWatchLaterRow();
        }
        window.dispatchEvent(new CustomEvent("vyla-user-lists-updated"));
    } catch (e) {
        showNotification("An unexpected error occurred. Please check the console.", "error");
    } finally {
        setTimeout(() => {
            isToggling = !1;
        }, 300);
    }
}
async function loadContent(type, id, title, season = null, episode = null, poster_path = null) {
    if (!auth.currentUser) return;
    const stringId = String(id);
    currentPlayerState.id = stringId;
    currentPlayerState.type = type;
    currentPlayerState.title = title;
    currentPlayerState.season = type === "tv" ? season : null;
    currentPlayerState.episode = type === "tv" ? episode : null;
    currentPlayerState.poster_path = poster_path;
    const initialProgress = {
        id: stringId,
        type: type,
        title: title,
        progress: {
            time: 0,
            duration: 0
        },
        last_updated: Date.now(),
        poster_path: poster_path
    };
    if (type === "tv") {
        initialProgress.season_number = season;
        initialProgress.episode_number = episode;
    }
    const watchProgress = auth.currentUser.watchProgress || {};
    watchProgress[stringId] = {
        ...watchProgress[stringId],
        ...initialProgress
    };
    auth.currentUser.watchProgress = watchProgress;
    if (!_lastSyncedProgress[stringId]) {
        _lastSyncedProgress[stringId] = !0;
        requestHistorySync();
    }
}

function storeDefaultMetadata() {
    defaultMetadata.title = document.title;
    defaultMetadata.description = document.querySelector('meta[name="description"]')?.getAttribute("content") || "";
    defaultMetadata.ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content") || "";
    defaultMetadata.ogDescription = document.querySelector('meta[property="og:description"]')?.getAttribute("content") || "";
    defaultMetadata.ogImage = document.querySelector('meta[property="og:image"]')?.getAttribute("content") || "";
}

function updatePageMetadata(title, description, imageUrl) {
    document.title = title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", description);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", title);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute("content", description);
    const ogImage = document.querySelector('meta[property="og:image"]');
    if (ogImage && imageUrl) ogImage.setAttribute("content", imageUrl);
}

function resetCastPage() {
    if (!castProfileImage) return;
    const profileWrapper = document.getElementById("cast-profile-image-wrapper");
    if (profileWrapper) profileWrapper.classList.add("skeleton-loading");
    castProfileImage.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    castProfileImage.alt = "";
    castName.classList.add("loading-state");
    castName.innerHTML = "<span>Loading Name...</span>";
    castKnownFor.textContent = "...";
    castBirthday.textContent = "...";
    castBirthplace.textContent = "...";
    castBiography.classList.add("loading-state");
    castBiography.innerHTML = "<span>Loading biography, please wait a moment. This might take a few seconds.</span><span>A short description about the cast member will appear here once loaded.</span><span></span>";
    renderSkeletonGrid(castFilmographyGrid, 12);
}
async function loadCastPageContent(personId) {
    resetCastPage();
    try {
        const [details, credits] = await Promise.all([fetchFromTMDB(`/person/${personId}`), fetchFromTMDB(`/person/${personId}/combined_credits`)]);
        if (!details || !credits) throw new Error("Failed to fetch cast member data.");
        const profileWrapper = document.getElementById("cast-profile-image-wrapper"),
            imageUrl = getImagePath(details.profile_path, "s");
        castProfileImage.onload = () => profileWrapper.classList.remove("skeleton-loading");
        castProfileImage.onerror = () => {
            profileWrapper.classList.remove("skeleton-loading");
            castProfileImage.src = LOCAL_SVG_PLACEHOLDER_CAST;
        };
        if (imageUrl) castProfileImage.src = imageUrl;
        else castProfileImage.onerror();
        castProfileImage.alt = details.name;
        castName.classList.remove("loading-state");
        castName.textContent = details.name;
        document.title = `${details.name} - Vyla`;
        castKnownFor.textContent = details.known_for_department || "N/A";
        castBirthday.textContent = details.birthday ? `${details.birthday} ${details.deathday ? `(Died: ${details.deathday})` : ""}` : "N/A";
        castBirthplace.textContent = details.place_of_birth || "N/A";
        castBiography.classList.remove("loading-state");
        castBiography.textContent = details.biography || "No biography available for this person.";
        fullFilmography = credits.cast.filter(item => (item.media_type === "movie" || item.media_type === "tv") && item.poster_path).map(item => ({
            ...item,
            type: item.media_type
        }));
        renderFilteredFilmography();
    } catch (error) {
        const container = document.querySelector("#cast-page .container");
        if (container) container.innerHTML = '<div class="empty-list-message"><p>Could not load details for this cast member. They may not exist or there was a network error.</p><a class="cta-button" href="/">Go Back</a></div>';
        showNotification("Error loading cast member.", "error");
    }
}

function renderFilteredFilmography() {
    if (!castFilmographyGrid || !filmographyFilter || !filmographySort) return;
    let itemsToRender = [...fullFilmography];
    const filterValue = filmographyFilter.value;
    if (filterValue !== "all") itemsToRender = itemsToRender.filter(item => item.media_type === filterValue);
    const sortValue = filmographySort.value;
    itemsToRender.sort((a, b) => {
        switch (sortValue) {
            case "popularity.desc":
                return b.popularity - a.popularity;
            case "release_date.desc": {
                const dateA = a.release_date || a.first_air_date,
                    dateB = b.release_date || b.first_air_date;
                if (!dateB) return 1;
                if (!dateA) return -1;
                return new Date(dateB) - new Date(dateA);
            }
            case "release_date.asc": {
                const dateAscA = a.release_date || a.first_air_date,
                    dateAscB = b.release_date || b.first_air_date;
                if (!dateAscA) return 1;
                if (!dateAscB) return -1;
                return new Date(dateAscA) - new Date(dateAscB);
            }
            case "vote_average.desc":
                return (b.vote_count > 10 ? b.vote_average : 0) - (a.vote_count > 10 ? a.vote_average : 0);
            default:
                return 0;
        }
    });
    renderContentGrid(castFilmographyGrid, itemsToRender, "No filmography found matching the criteria.");
}

function openTrailerModal(youtubeKey) {
    if (trailerModal && trailerModalIframe) {
        trailerModalIframe.src =
            `https://www.youtube.com/embed/${youtubeKey}` +
            `?autoplay=1&mute=1&rel=0&playsinline=1&controls=0&modestbranding=1&iv_load_policy=3&fs=0&disablekb=1`;

        trailerModalIframe.setAttribute(
            "allow",
            "autoplay; encrypted-media; fullscreen; picture-in-picture"
        );

        trailerModal.classList.add("active");
        document.body.style.overflow = "hidden";
    }
}

function closeTrailerModal() {
    if (trailerModal && trailerModalIframe) {
        trailerModalIframe.src = "";
        trailerModal.classList.remove("active");
        document.body.style.overflow = "";
    }
}
let deferredInstallPrompt = null;

pwaInstallBanner = document.getElementById("pwa-install-banner"),
    pwaInstallMessage = document.getElementById("pwa-install-message"),
    pwaInstallButton = document.getElementById("pwa-install-button"),
    pwaDismissButton = document.getElementById("pwa-dismiss-button");

PWA_PROMPT_DISMISSED_KEY = "vylaPwaPromptDismissed";

function isAppInstalled() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === !0;
}

function hasDismissedPwaPrompt() {
    return window.auth.getSetting(PWA_PROMPT_DISMISSED_KEY, !1);
}

function showPwaInstallPrompt() {
    if (isAppInstalled() || hasDismissedPwaPrompt()) {
        if (pwaInstallBanner) pwaInstallBanner.classList.add("hidden");
        return;
    }
    const isMobile = /Mobi|Android/i.test(navigator.userAgent),
        isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) && !window.MSStream,
        isAndroid = /Android/i.test(navigator.userAgent);
    let message = "",
        showInstallButton = !1;
    if (deferredInstallPrompt) {
        message = "<strong>Install Vyla as an App!</strong><br>Click the 'Install App' button or look for the <i class='fas fa-download pwa-icon-inline'></i> icon in your address bar for a better, fullscreen experience.";
        showInstallButton = !0;
    } else if (isIOS) message = "<strong>Get the Vyla App!</strong><br>Tap the <i class='fas fa-share-square pwa-icon-inline'></i> (Share) icon, then scroll down and tap 'Add to Home Screen'.";
    else if (isAndroid) message = "<strong>Add Vyla to Home!</strong><br>Tap your browser's menu <i class='fas fa-ellipsis-v pwa-icon-inline'></i> (three dots) and select 'Add to Home screen' or 'Install app'.";
    else if (isMobile) message = "<strong>Get the Vyla App!</strong><br>Use your browser's 'Add to Home Screen' or 'Install app' feature for easy access.";
    else {
        if (pwaInstallBanner) pwaInstallBanner.classList.add("hidden");
        return;
    }
    if (message && pwaInstallBanner && pwaInstallMessage && pwaInstallButton) {
        pwaInstallMessage.innerHTML = message;
        pwaInstallButton.classList.toggle("hidden", !showInstallButton);
        pwaInstallBanner.classList.remove("hidden");
    } else if (pwaInstallBanner) pwaInstallBanner.classList.add("hidden");
}
window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
});
if (pwaInstallButton) pwaInstallButton.addEventListener("click", async () => {
    if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        const {
            outcome
        } = await deferredInstallPrompt.userChoice;
        if (outcome === "accepted") {
            if (pwaInstallBanner) pwaInstallBanner.classList.add("hidden");
            deferredInstallPrompt = null;
        }
    }
});
if (pwaDismissButton && pwaInstallBanner) pwaDismissButton.addEventListener("click", () => {
    pwaInstallBanner.classList.add("hidden");
    window.auth.updateSetting(PWA_PROMPT_DISMISSED_KEY, !0);
});
window.addEventListener("appinstalled", () => {
    if (pwaInstallBanner) pwaInstallBanner.classList.add("hidden");
    deferredInstallPrompt = null;
    window.auth.updateSetting(PWA_PROMPT_DISMISSED_KEY, !1);
});

function sanitizeAndDeduplicate(list) {
    if (!Array.isArray(list)) return [];
    const uniqueItems = new Map;
    list.forEach(item => {
        if (item && typeof item === "object" && typeof item.id !== "undefined" && typeof item.type === "string") {
            const itemIdStr = String(item.id),
                itemTypeStr = item.type.toLowerCase();
            if (!["movie", "tv"].includes(itemTypeStr)) return;
            const key = `${itemIdStr}-${itemTypeStr}`;
            if (!uniqueItems.has(key)) {
                if (typeof item.dateAdded !== "number") item.dateAdded = Date.now() - (list.indexOf(item) * 1000);
                uniqueItems.set(key, {
                    id: itemIdStr,
                    type: itemTypeStr,
                    title: item.title || item.name || "Unknown Title",
                    poster_path: item.poster_path || null,
                    dateAdded: item.dateAdded
                });
            }
        }
    });
    return Array.from(uniqueItems.values());
}
window.showNotification = function (message, type = "info", duration = 5000, onUndo = null) {
    const container = document.getElementById("notification-container");
    if (!container) return;
    const notification = document.createElement("div");
    notification.className = `notification notification--${type}`;
    const iconClass = {
        "info": "fas fa-info-circle",
        "success": "fas fa-check-circle",
        "error": "fas fa-exclamation-triangle",
        "add": "fas fa-plus-circle",
        "remove": "fas fa-minus-circle",
        "action": "fas fa-bell"
    }[type] || "fas fa-bell";
    let html = `<div class="notification-icon"><i class="${iconClass}"></i></div><div class="notification-body"><p class="notification-message">${message}</p></div>`;
    if (onUndo) html += '<button class="notification-undo-btn">Undo</button>';
    html += `<button class="notification-close">×</button><div class="notification-progress" style="animation: progress-bar-animation ${duration / 1000}s linear forwards;"></div>`;
    notification.innerHTML = html;
    container.appendChild(notification);
    setTimeout(() => notification.classList.add("show"), 10);
    const closeBtn = notification.querySelector(".notification-close"),
        undoBtn = notification.querySelector(".notification-undo-btn");
    let removeTimeout = setTimeout(() => {
        notification.classList.remove("show");
        notification.addEventListener("transitionend", () => notification.remove());
    }, duration);
    const closeNotification = () => {
        clearTimeout(removeTimeout);
        notification.classList.remove("show");
        notification.addEventListener("transitionend", () => notification.remove());
    };
    closeBtn.addEventListener("click", closeNotification);
    if (undoBtn && onUndo) undoBtn.addEventListener("click", () => {
        onUndo();
        closeNotification();
    });
    return notification;
};

function updateNavbarForPage(pageId) {
    if (!mainNavbar) return;
    if (pageId === "home") {
        if (window.scrollY > 50) mainNavbar.classList.remove("navbar-transparent");
        else mainNavbar.classList.add("navbar-transparent");
    } else mainNavbar.classList.remove("navbar-transparent");
}
let _loginBgController = null;
async function populateLoginBackground(scroller, {
    force = !1
} = {}) {
    if (!scroller) return;
    if (!force && scroller.dataset.bgPopulated === "1") {
        scroller.classList.add("animations-active");
        return;
    }
    if (_loginBgController) _loginBgController.abort();
    _loginBgController = new AbortController();
    const signal = _loginBgController.signal;
    scroller.innerHTML = "";
    scroller.classList.remove("animations-active");
    try {
        const [d1, d2] = await Promise.all([fetchFromTMDB("/movie/popular", {
            page: 1
        }, signal), fetchFromTMDB("/movie/popular", {
            page: 2
        }, signal)]);
        if (signal.aborted) return;
        let posters = Array.from(new Set([...(d1?.results || []), ...(d2?.results || [])].map(i => i.poster_path).filter(Boolean)));
        if (!posters.length) return;
        for (let i = posters.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [posters[i], posters[j]] = [posters[j], posters[i]];
        }
        const isMobile = window.innerWidth <= 768,
            numRows = isMobile ? 6 : 8,
            perRow = isMobile ? 30 : 25,
            frag = document.createDocumentFragment();
        for (let i = 1; i <= numRows; i++) {
            const row = document.createElement("div");
            row.className = `scroller-row scroller-row-${i}`;
            const inner = document.createDocumentFragment();
            for (let j = 0; j < perRow; j++) {
                const img = document.createElement("img");
                img.src = getImagePath(posters[(i * perRow + j) % posters.length], "s");
                img.alt = "";
                img.setAttribute("aria-hidden", "true");
                inner.appendChild(img);
            }
            const originals = Array.from(inner.childNodes).map(n => n.cloneNode(!0));
            row.appendChild(inner);
            originals.forEach(n => row.appendChild(n));
            frag.appendChild(row);
        }
        if (signal.aborted) return;
        scroller.appendChild(frag);
        scroller.dataset.bgPopulated = "1";
        requestAnimationFrame(() => scroller.classList.add("animations-active"));
    } catch (e) {
        if (e.name !== "AbortError") console.error(e);
    }
}

function getYear(dateString) {
    return dateString ? new Date(dateString).getFullYear() : "N/A";
}

function setupTrailerScroller(gridId) {
    const grid = document.getElementById(gridId);
    if (!grid || !grid.parentElement.classList.contains("trailers-scroll-wrapper")) return;
    const wrapper = grid.parentElement,
        prevBtn = wrapper.querySelector(".trailer-scroll-arrow.prev"),
        nextBtn = wrapper.querySelector(".trailer-scroll-arrow.next");
    if (!prevBtn || !nextBtn) return;
    const checkScrollBounds = () => {
        if (!grid || !prevBtn || !nextBtn) return;
        const scrollLeft = grid.scrollLeft,
            isAtEnd = scrollLeft >= (grid.scrollWidth - grid.clientWidth - 1);
        prevBtn.disabled = scrollLeft <= 0;
        nextBtn.disabled = isAtEnd;
        if (wrapper.classList.contains("trailers-scroll-wrapper")) wrapper.classList.toggle("scrolled-to-end", isAtEnd);
    };
    prevBtn.addEventListener("click", () => grid.scrollBy({
        left: -(grid.clientWidth * .8),
        behavior: "smooth"
    }));
    nextBtn.addEventListener("click", () => grid.scrollBy({
        left: grid.clientWidth * .8,
        behavior: "smooth"
    }));
    if (grid._resizeObserver) grid._resizeObserver.disconnect();
    const observer = new ResizeObserver(() => requestAnimationFrame(checkScrollBounds));
    observer.observe(grid);
    grid._resizeObserver = observer;
    grid.addEventListener("scroll", checkScrollBounds, {
        passive: !0
    });
    setTimeout(checkScrollBounds, 100);
}

function getContentRating(data) {
    if (data.content_ratings?.results) {
        const usRating = data.content_ratings.results.find(r => r.iso_3166_1 === "US");
        if (usRating?.rating) return usRating.rating;
    }
    if (data.release_dates?.results) {
        const usRelease = data.release_dates.results.find(r => r.iso_3166_1 === "US");
        if (usRelease?.release_dates?.[0]?.certification) return usRelease.release_dates[0].certification;
    }
    return data.adult ? "18+" : "NR";
}

function checkServiceWorkerVersion() {
    if ("serviceWorker" in navigator) {
        navigator.serviceWorker.getRegistrations().then(async registrations => {
            if (registrations.length > 0) {
                const confirmed = await window.auth.showCustomConfirm({
                    title: "Update Available",
                    message: "It looks like you're using an outdated version of Vyla.",
                    okText: "Update",
                    cancelText: null
                });
                if (confirmed) {
                    Promise.all(registrations.map(r => r.unregister())).then(() => {
                        if ("caches" in window) caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k)))).then(() => window.location.reload());
                        else window.location.reload();
                    }).catch(() => window.location.reload());
                }
            }
        }).catch(() => { });
    }
}
document.addEventListener("DOMContentLoaded", async () => {
    try {
        const mobileStyles = document.createElement("style");
        mobileStyles.textContent = "@media (hover: none) and (pointer: coarse), (max-width: 768px) { .content-card .card-actions .favorite-toggle, .content-card .card-actions .watch-later-toggle { display: none; } }";
        document.head.appendChild(mobileStyles);
        cacheDOMElements();
        setupDetailsOverlay();
        storeDefaultMetadata();
        setupEventListeners();
        updateOverlayBackgrounds();
        window.addEventListener("vyla-auth-ready", async () => {
            await startApp();
            showPwaInstallPrompt();
        }, {
            once: !0
        });
        await window.auth.init();
        checkServiceWorkerVersion();
        const initialBanner = document.getElementById("maintenance-banner");
        const loadMaintenanceFromDB = async () => {
            try {
                if (window.auth?.supabase) {
                    const {
                        data,
                        error
                    } = await window.auth.supabase.from("site_config").select("value").eq("key", "maintenance_mode").single();
                    if (!error && data?.value) {
                        const {
                            active,
                            message,
                            type,
                            mediaType,
                            mediaUrl
                        } = data.value;
                        updateMaintenanceBanner(active, message, type, mediaType, mediaUrl);
                        return;
                    }
                }
            } catch (e) { }
            try {
                const localConfig = localStorage.getItem("maintenance_config");
                if (localConfig) {
                    const {
                        active,
                        message,
                        type,
                        mediaType,
                        mediaUrl
                    } = JSON.parse(localConfig);
                    updateMaintenanceBanner(active, message, type, mediaType, mediaUrl);
                    return;
                }
            } catch (e) { }
            if (window.VylaInitialState?.maintenance) {
                const {
                    active,
                    message,
                    type,
                    mediaType,
                    mediaUrl
                } = window.VylaInitialState.maintenance;
                updateMaintenanceBanner(active, message, type, mediaType, mediaUrl);
            } else if (initialBanner) applyMaintenanceLayout();
        };
        if (window.auth?.supabase) loadMaintenanceFromDB();
        else {
            const checkAuth = setInterval(() => {
                if (window.auth?.supabase) {
                    clearInterval(checkAuth);
                    loadMaintenanceFromDB();
                }
            }, 100);
            setTimeout(() => clearInterval(checkAuth), 5000);
        }
        window.addEventListener("resize", applyMaintenanceLayout);
    } catch (error) { }
});
let mouseMoveRaf;

function handleGlobalMouseMove(e) {
    if (mouseMoveRaf) return;
    mouseMoveRaf = requestAnimationFrame(() => {
        const x = e.clientX || (e.touches && e.touches[0].clientX),
            y = e.clientY || (e.touches && e.touches[0].clientY);
        if (x !== undefined && y !== undefined) {
            document.documentElement.style.setProperty("--cursor-x", `${x}px`);
            document.documentElement.style.setProperty("--cursor-y", `${y}px`);
            document.documentElement.style.setProperty("--cursor-opacity", "1");
        }
        mouseMoveRaf = null;
    });
}

function handleGlobalMouseLeave() {
    if (mouseMoveRaf) {
        cancelAnimationFrame(mouseMoveRaf);
        mouseMoveRaf = null;
    }
    document.documentElement.style.setProperty("--cursor-opacity", "0");
}

_interactiveBorderTargets = new WeakSet;

function addInteractiveBorderListeners(element) {
    if (_interactiveBorderTargets.has(element)) return;
    _interactiveBorderTargets.add(element);
    let rect = null,
        rafId = null,
        leaveTimeout;
    const updateRect = () => {
        rect = element.getBoundingClientRect();
    },
        handleMove = (clientX, clientY) => {
            clearTimeout(leaveTimeout);
            if (!rect) updateRect();
            if (rafId) return;
            rafId = requestAnimationFrame(() => {
                const x = clientX - rect.left,
                    y = clientY - rect.top;
                element.style.setProperty("--x", `${x}px`);
                element.style.setProperty("--y", `${y}px`);
                element.style.setProperty("--opacity", "1");
                rafId = null;
            });
        },
        handleLeave = () => {
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = null;
            }
            element.style.setProperty("--opacity", "0");
        };
    element.addEventListener("mouseenter", updateRect);
    element.addEventListener("mousemove", e => handleMove(e.clientX, e.clientY));
    element.addEventListener("mouseleave", handleLeave);
    element.addEventListener("touchstart", e => {
        updateRect();
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
    }, {
        passive: !0
    });
    element.addEventListener("touchmove", e => handleMove(e.touches[0].clientX, e.touches[0].clientY), {
        passive: !0
    });
    element.addEventListener("touchend", () => leaveTimeout = setTimeout(handleLeave, 500));
    element.addEventListener("touchcancel", handleLeave);
}

function applyInteractiveBorders() {
    document.querySelectorAll(".nav-search-container, .login-modal-pane, .custom-confirm-box, .notification, #pwa-install-banner, .help-mobile-nav-menu, .help-search-wrapper, .help-mobile-nav-toggle, #player-drawer, .debug-text, .faq-item, .acknowledgment-card, #help-search-input, .hero-search-wrapper, .status-pill").forEach(element => {
        element.classList.add("js-interactive-border");
        addInteractiveBorderListeners(element);
    });
}

function syncLanguageDropdown() {
    const savedLang = window.auth.getSetting("vyla_language", "en"),
        langSelect = document.getElementById("setting-language-select");
    if (langSelect) {
        langSelect.value = savedLang;
        langSelect.onchange = () => {
            const lang = langSelect.value,
                domain = window.location.hostname;
            window.auth.updateSetting("vyla_language", lang);
            if (localStorage) localStorage.setItem("vyla_language", lang);
            document.cookie = "googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
            document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=${domain}`;
            document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; domain=.${domain}`;
            if (lang !== "en") {
                document.cookie = `googtrans=/auto/${lang}; path=/;`;
                document.cookie = `googtrans=/auto/${lang}; path=/; domain=${domain}`;
                document.cookie = `googtrans=/auto/${lang}; path=/; domain=.${domain}`;
            }
            window.location.reload();
        };
    }
}
document.addEventListener("DOMContentLoaded", syncLanguageDropdown);
window.addEventListener("vyla-auth-ready", () => {
    updateNavbarAvatar();
    syncLanguageDropdown();
});
document.body.dataset.path = window.location.pathname;
class StatusPill {
    constructor() {
        if (window._vylaStatusPillInstance) return window._vylaStatusPillInstance;
        window._vylaStatusPillInstance = this;
        this.onlineCount = 0;
        this.totalAccounts = 0;
        this.statusPill = document.getElementById("statusPill");
        this.onlineCountEl = document.getElementById("onlineCount");
        this.totalAccountsEl = document.getElementById("totalAccounts");
        this.init();
    }
    init() {
        if (!this.statusPill) return;
        window.addEventListener("vyla-auth-ready", () => this.fetchOnce(), {
            once: !0
        });
        if (this.statusPill) this.statusPill.addEventListener("click", () => this.showDetailedStatus());
        window.addEventListener("vyla-status-pill-update", e => {
            if (e.detail && e.detail.onlineUsers !== undefined) {
                this.onlineCount = e.detail.onlineUsers;
                this.updateDisplay();
            }
        });
    }
    async fetchOnce() {
        try {
            if (window.auth && window.auth.supabase) {
                const {
                    count
                } = await window.auth.supabase.from("profiles").select("*", {
                    count: "exact",
                    head: !0
                });
                if (count !== null) this.totalAccounts = count;
            }
        } catch (e) { }
        this.updateDisplay();
    }
    updateDisplay() {
        if (this.onlineCountEl) this.onlineCountEl.textContent = this.onlineCount;
        if (this.totalAccountsEl) this.totalAccountsEl.textContent = this.totalAccounts.toLocaleString();
    }
    showDetailedStatus() {
        const existing = document.querySelector(".status-details-tooltip");
        if (existing) {
            existing.remove();
            return;
        }
        const details = document.createElement("div");
        details.className = "status-details-tooltip";
        details.innerHTML = `<div class="status-detail-item"><i class="fas fa-users status-users-icon"></i><span>${this.totalAccounts.toLocaleString()} total accounts</span></div><div class="status-detail-item"><i class="fas fa-clock"></i><span>Updated on page load</span></div>`;
        const rect = this.statusPill.getBoundingClientRect();
        details.style.cssText = `position:fixed;bottom:${window.innerHeight - rect.top + 10}px;left:50%;transform:translateX(-50%);z-index:1001`;
        document.body.appendChild(details);
        setTimeout(() => details.parentNode && details.remove(), 3000);
    }
}
document.addEventListener("DOMContentLoaded", () => new StatusPill());
window.addEventListener("beforeunload", () => {
    if (syncHistoryTimeout) clearTimeout(syncHistoryTimeout);
    if (window.auth && typeof window.auth.syncWatchProgress === "function") window.auth.syncWatchProgress();
    if (homePageCarousel) homePageCarousel.destroy();
});

styleSheet = document.createElement("style");
styleSheet.textContent = ".status-details-tooltip{background:var(--glass-base-bg-darker);backdrop-filter:blur(var(--glass-blur));-webkit-backdrop-filter:blur(var(--glass-blur));border:1px solid var(--border-color);border-radius:var(--border-radius-soft);padding:var(--spacing-sm);box-shadow:var(--glass-shadow);animation:fadeInUp .3s ease-out;min-width:200px}.status-detail-item{display:flex;align-items:center;gap:var(--spacing-xs);margin-bottom:var(--spacing-xs);color:var(--primary-text-color);font-size:12px}.status-detail-item:last-child{margin-bottom:0}.status-pill.skeleton-loading .status-text{visibility:hidden;opacity:0}.status-pill.skeleton-loading .status-item{position:relative}.status-pill.skeleton-loading .status-item::after{content:'';position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:20px;height:12px;background:linear-gradient(90deg,var(--skeleton-base) 0,var(--skeleton-highlight) 50%,var(--skeleton-base) 100%);background-size:200% 100%;animation:skeleton-bg-shimmer 1.5s infinite linear;border-radius:4px}@keyframes skeleton-bg-shimmer{0%{background-position:-200% 0}100%{background-position:200% 0}}@keyframes fadeInUp{from{opacity:0;transform:translateX(-50%) translateY(10px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}";
document.head.appendChild(styleSheet);
window.fetchFromTMDB = fetchFromTMDB;
window.addEventListener("vyla-auth-ready", () => {
    if (window.realtime && window.auth && window.auth.currentUser) window.realtime.init(window.auth.supabase, window.auth.currentUser);
});
window.addEventListener("load", () => {
    console.log(`Page load time: ${(performance.now() - window.siteLoadStart).toFixed(2)} ms`);
});