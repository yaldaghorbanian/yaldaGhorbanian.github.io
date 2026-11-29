
/* =====================================
   THEME MANAGEMENT
===================================== */

(() => {
    "use strict";

    const storageKey = "personal-website-theme";

    // Theme functions
    function getPreferredTheme() {
        const savedTheme = localStorage.getItem(storageKey);

        if (savedTheme === "light" || savedTheme === "dark") {
            return savedTheme;
        }

        return window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
    }

    function applyTheme(theme) {
        document.documentElement.setAttribute("data-theme", theme);

        const icon = document.querySelector("[data-theme-icon]");

        if (icon) {
            icon.textContent = theme === "dark" ? "☀" : "☾";
        }
    }
        
    /* =====================================
    SEARCH ENGINE
    ===================================== */

    function initializeSearch() {
        const input = document.querySelector("#site-search-input");
        const form = document.querySelector("#site-search-form");
        const resultsContainer = document.querySelector("#search-results");
        const status = document.querySelector("#search-status");

        if (!input || !form || !resultsContainer || !status) {
            return;
        }

        const language = document.documentElement.lang;
        const isPersian = language.startsWith("fa");
        const dataUrl = isPersian ? "/fa/index.json" : "/index.json";

        const messages = {
            empty: isPersian
                ? "عبارت موردنظر را وارد کن."
                : "Enter a search term to explore the articles.",
            loading: isPersian
                ? "در حال بارگذاری..."
                : "Loading search index...",
            noResults: isPersian
                ? "نتیجه‌ای برای این عبارت پیدا نشد."
                : "No results found for your search.",
            results: isPersian
                ? "نتیجه پیدا شد"
                : "results found",
            result: isPersian
                ? "نتیجه پیدا شد"
                : "result found",
            error: isPersian
                ? "بارگذاری اطلاعات جست‌وجو با مشکل مواجه شد."
                : "Could not load the search index.",
            minLength: isPersian
                ? "برای جست‌وجو حداقل دو حرف وارد کن."
                : "Please enter at least two characters."
        };

        function normalizeText(value) {
            return String(value || "")
                .normalize("NFKC")
                .toLowerCase()
                .replace(/[يى]/g, "ی")
                .replace(/ك/g, "ک")
                .replace(/ۀ/g, "ه")
                .replace(/ة/g, "ه")
                .replace(/[\u064B-\u065F\u0670]/g, "")
                .replace(/\u0640/g, "")
                .replace(/\s+/g, " ")
                .trim();
        }

        let searchIndex = [];
        let isLoaded = false;
        let loadError = false;
        let debounceTimer;

        status.textContent = messages.loading;

        const searchPromise = fetch(dataUrl)
            .then(response => {
                if (!response.ok) {
                    throw new Error("Search index unavailable");
                }

                return response.json();
            })
            .then(data => {
                searchIndex = Array.isArray(data) ? data : [];
                isLoaded = true;

                status.textContent = messages.empty;
            })
            .catch(error => {
                console.error("Search error:", error);
                loadError = true;
                status.textContent = messages.error;
            });

        function appendHighlightedText(element, text, query) {
            const normalizedText = normalizeText(text);
            const terms = [...new Set(
                normalizeText(query).split(" ").filter(term => term.length >= 2)
            )];

            if (!terms.length) {
                element.textContent = text;
                return;
            }

            // Map normalized characters to their original positions.
            let normalized = "";
            const positionMap = [];

            let originalIndex = 0;
            let previousWasSpace = false;

            for (const char of text) {
                const start = originalIndex;
                const end = start + char.length;
                originalIndex = end;

                const normalizedChar = normalizeText(char);

                for (const unit of normalizedChar) {
                    if (unit === " ") {
                        if (previousWasSpace) continue;
                        previousWasSpace = true;
                    } else {
                        previousWasSpace = false;
                    }

                    normalized += unit;

                    for (let i = 0; i < unit.length; i++) {
                        positionMap.push({ start, end });
                    }
                }
            }

            const ranges = [];

            terms.forEach(term => {
                let searchFrom = 0;
                let index;

                while ((index = normalized.indexOf(term, searchFrom)) !== -1) {
                    const first = positionMap[index];
                    const last = positionMap[index + term.length - 1];

                    if (first && last) {
                        ranges.push({
                            start: first.start,
                            end: last.end
                        });
                    }

                    searchFrom = index + term.length;
                }
            });

            ranges.sort((a, b) => a.start - b.start);

            const mergedRanges = [];

            ranges.forEach(range => {
                const previous = mergedRanges[mergedRanges.length - 1];

                if (previous && range.start <= previous.end) {
                    previous.end = Math.max(previous.end, range.end);
                } else {
                    mergedRanges.push({ ...range });
                }
            });

            let lastIndex = 0;

            mergedRanges.forEach(range => {
                element.appendChild(
                    document.createTextNode(
                        text.slice(lastIndex, range.start)
                    )
                );

                const mark = document.createElement("mark");
                mark.textContent = text.slice(range.start, range.end);

                element.appendChild(mark);

                lastIndex = range.end;
            });

            element.appendChild(
                document.createTextNode(text.slice(lastIndex))
            );
        }

        function createResult(item, query) {
            const article = document.createElement("article");
            article.className = "search-result";

            const meta = document.createElement("div");
            meta.className = "search-result-meta";
            meta.textContent = item.date || "";

            const heading = document.createElement("h2");
            const link = document.createElement("a");
            link.href = item.url;
            appendHighlightedText(link, item.title, query);
            heading.appendChild(link);

            const description = document.createElement("p");
            const summary = item.description ||
                String(item.content || "").slice(0, 220);

            appendHighlightedText(description, summary, query);

            article.append(meta, heading, description);

            const tags = [
                ...(item.categories || []),
                ...(item.tags || [])
            ];

            if (tags.length) {
                const tagContainer = document.createElement("div");
                tagContainer.className = "search-result-tags";

                tags.forEach(tag => {
                    const span = document.createElement("span");
                    span.textContent = tag;
                    tagContainer.appendChild(span);
                });

                article.appendChild(tagContainer);
            }

            return article;
        }

        function performSearch(query) {
            const normalizedQuery = normalizeText(query);

            resultsContainer.replaceChildren();

            if (!normalizedQuery) {
                status.textContent = messages.empty;
                return;
            }

            if (normalizedQuery.length < 2) {
                status.textContent = messages.minLength;
                return;
            }

            if (loadError) {
                status.textContent = messages.error;
                return;
            }

            if (!isLoaded) {
                status.textContent = messages.loading;
                return;
            }

            const terms = normalizedQuery.split(" ").filter(Boolean);

            const matches = searchIndex
                .map(item => {
                    const title = normalizeText(item.title);
                    const description = normalizeText(item.description);
                    const content = normalizeText(item.content);
                    const tags = normalizeText([
                        ...(item.tags || []),
                        ...(item.categories || [])
                    ].join(" "));

                    const searchableText = [
                        title,
                        description,
                        content,
                        tags
                    ].join(" ");

                    const matchedTerms = terms.filter(term =>
                        searchableText.includes(term)
                    );

                    if (matchedTerms.length !== terms.length) {
                        return null;
                    }

                    let score = 0;

                    terms.forEach(term => {
                        if (title.includes(term)) score += 10;
                        if (description.includes(term)) score += 5;
                        if (tags.includes(term)) score += 4;
                        if (content.includes(term)) score += 1;
                    });

                    return { item, score };
                })
                .filter(Boolean)
                .sort((a, b) => b.score - a.score);

            if (!matches.length) {
                status.textContent = messages.noResults;
                return;
            }

            const resultLabel = matches.length === 1
                ? messages.result
                : messages.results;

            status.textContent =
                `${matches.length} ${resultLabel}`;

            matches.slice(0, 20).forEach(match => {
                resultsContainer.appendChild(
                    createResult(match.item, normalizedQuery)
                );
            });
        }

        function updateSearchUrl(query) {
            const url = new URL(window.location.href);
            const cleanQuery = query.trim();

            if (cleanQuery) {
                url.searchParams.set("q", cleanQuery);
            } else {
                url.searchParams.delete("q");
            }

            window.history.replaceState({}, "", url);
        }

        function handleInput() {
            clearTimeout(debounceTimer);

            updateSearchUrl(input.value);

            debounceTimer = setTimeout(() => {
                performSearch(input.value);
            }, 250);
        }

        input.addEventListener("input", handleInput);

        form.addEventListener("submit", event => {
            event.preventDefault();
            clearTimeout(debounceTimer);

            updateSearchUrl(input.value);
            performSearch(input.value);
        });

        searchPromise.then(() => {
            if (input.value.trim()) {
                performSearch(input.value);
            }
        });

        const initialQuery =
            new URLSearchParams(window.location.search).get("q");

        if (initialQuery) {
            input.value = initialQuery;
        }
    }

    // Initialize all interactive elements
    function initializeSite() {
        initializeSearch();

        // Theme toggle
        const themeButton = document.querySelector("[data-theme-toggle]");

        if (themeButton) {
            themeButton.addEventListener("click", () => {
                const currentTheme =
                    document.documentElement.getAttribute("data-theme");

                const newTheme =
                    currentTheme === "dark" ? "light" : "dark";

                localStorage.setItem(storageKey, newTheme);
                applyTheme(newTheme);
            });
        }

        // Mobile navigation
        const menuButton =
            document.querySelector("[data-menu-toggle]");

        const navigation =
            document.querySelector("#main-navigation");

        const menuIcon =
            document.querySelector("[data-menu-icon]");

        if (menuButton && navigation) {

            function setMenuState(isOpen) {
                navigation.classList.toggle("is-open", isOpen);

                menuButton.setAttribute(
                    "aria-expanded",
                    String(isOpen)
                );

                menuButton.setAttribute(
                    "aria-label",
                    isOpen
                        ? "Close navigation menu"
                        : "Open navigation menu"
                );

                if (menuIcon) {
                    menuIcon.textContent = isOpen ? "✕" : "☰";
                }
            }

            menuButton.addEventListener("click", () => {
                const isOpen =
                    navigation.classList.contains("is-open");

                setMenuState(!isOpen);
            });

            navigation.querySelectorAll("a").forEach(link => {
                link.addEventListener("click", () => {
                    setMenuState(false);
                });
            });

            document.addEventListener("keydown", event => {
                if (event.key === "Escape") {
                    setMenuState(false);
                }
            });

            // Close menu when clicking outside
            document.addEventListener("click", event => {
                if (
                    navigation.classList.contains("is-open") &&
                    !navigation.contains(event.target) &&
                    !menuButton.contains(event.target)
                ) {
                    setMenuState(false);
                }
            });
        }
    }

    // Apply theme immediately to avoid a flash
    applyTheme(getPreferredTheme());

    // Run initialization when DOM is ready
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initializeSite);
    } else {
        initializeSite();
    }

})();
