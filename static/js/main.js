document.addEventListener('DOMContentLoaded', () => {
    // App State
    let releaseData = [];
    let activeFilter = 'all';
    let searchQuery = '';

    // DOM Elements
    const refreshBtn = document.getElementById('refreshBtn');
    const retryBtn = document.getElementById('retryBtn');
    const searchInput = document.getElementById('searchInput');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    const filterChips = document.getElementById('filterChips');
    const cacheStatus = document.getElementById('cacheStatus');
    const loadingState = document.getElementById('loadingState');
    const errorState = document.getElementById('errorState');
    const errorMessage = document.getElementById('errorMessage');
    const emptyState = document.getElementById('emptyState');
    const releaseTimeline = document.getElementById('releaseTimeline');

    // Fetch releases from backend
    async function fetchReleases(forceRefresh = false) {
        setLoading(true);
        try {
            const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            
            const result = await response.json();
            
            if (result.status === 'success' || result.status === 'error_fallback') {
                releaseData = result.data || [];
                updateCacheStatus(result.source, result.timestamp);
                renderTimeline();
            } else {
                throw new Error(result.message || 'Unknown error occurred while fetching release notes.');
            }
        } catch (error) {
            console.error('Fetch Error:', error);
            showError(error.message);
        } finally {
            setLoading(false);
        }
    }

    // Update loader state
    function setLoading(isLoading) {
        const refreshIcon = refreshBtn.querySelector('.spinner-icon');
        if (isLoading) {
            loadingState.style.display = 'flex';
            releaseTimeline.style.display = 'none';
            emptyState.style.display = 'none';
            errorState.style.display = 'none';
            refreshBtn.disabled = true;
            refreshIcon.classList.add('spinning');
        } else {
            loadingState.style.display = 'none';
            refreshBtn.disabled = false;
            refreshIcon.classList.remove('spinning');
        }
    }

    // Show error state
    function showError(message) {
        errorMessage.textContent = message;
        errorState.style.display = 'flex';
        releaseTimeline.style.display = 'none';
        emptyState.style.display = 'none';
        loadingState.style.display = 'none';
    }

    // Update cache indicator badge
    function updateCacheStatus(source, timestamp) {
        const dot = cacheStatus.querySelector('.status-dot');
        const text = cacheStatus.querySelector('.status-text');
        
        dot.className = 'status-dot ' + source;
        
        const date = new Date(timestamp * 1000);
        const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        if (source === 'fresh') {
            text.textContent = `Live Feed (updated ${timeStr})`;
        } else {
            text.textContent = `Cached (updated ${timeStr})`;
        }
    }

    // Filter and Render release timeline
    function renderTimeline() {
        releaseTimeline.innerHTML = '';
        let visibleEntriesCount = 0;

        releaseData.forEach(entry => {
            // Filter items in the entry
            const filteredItems = entry.items.filter(item => {
                // Filter by chip type
                const matchesType = activeFilter === 'all' || item.type.toLowerCase() === activeFilter.toLowerCase();
                
                // Filter by search query
                const matchesSearch = !searchQuery || 
                    item.text.toLowerCase().includes(searchQuery) ||
                    item.type.toLowerCase().includes(searchQuery) ||
                    entry.date.toLowerCase().includes(searchQuery);
                
                return matchesType && matchesSearch;
            });

            // Only render date group if it has matching items
            if (filteredItems.length > 0) {
                visibleEntriesCount++;
                
                const timelineGroup = document.createElement('div');
                timelineGroup.className = 'timeline-date-group';

                const timelineDot = document.createElement('div');
                timelineDot.className = 'timeline-dot';
                timelineGroup.appendChild(timelineDot);

                const dateHeader = document.createElement('h2');
                dateHeader.className = 'timeline-date';
                dateHeader.textContent = entry.date;
                timelineGroup.appendChild(dateHeader);

                const cardsContainer = document.createElement('div');
                cardsContainer.className = 'timeline-cards';

                filteredItems.forEach(item => {
                    const card = createCard(entry.date, entry.link, item);
                    cardsContainer.appendChild(card);
                });

                timelineGroup.appendChild(cardsContainer);
                releaseTimeline.appendChild(timelineGroup);
            }
        });

        // Toggle visibility of empty state
        if (visibleEntriesCount === 0) {
            emptyState.style.display = 'flex';
            releaseTimeline.style.display = 'none';
        } else {
            emptyState.style.display = 'block';
            releaseTimeline.style.display = 'block';
        }
    }

    // Create a release note card element
    function createCard(date, link, item) {
        const card = document.createElement('div');
        card.className = 'update-card';

        const header = document.createElement('div');
        header.className = 'card-header';

        const typeLower = item.type.toLowerCase();
        let badgeClass = 'badge-update';
        if (['feature', 'issue', 'deprecated', 'changed', 'fixed'].includes(typeLower)) {
            badgeClass = `badge-${typeLower}`;
        }
        
        header.innerHTML = `
            <span class="badge ${badgeClass}">${item.type}</span>
            <div class="card-actions">
                <button class="btn-icon-only btn-copy" title="Copy text to clipboard">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                    </svg>
                </button>
                <button class="btn-icon-only btn-tweet" title="Share update on X (Twitter)">
                    <!-- Modern X Logo / Twitter -->
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                </button>
            </div>
        `;

        const content = document.createElement('div');
        content.className = 'card-content';
        content.innerHTML = item.html;

        card.appendChild(header);
        card.appendChild(content);

        // Bind Action Events
        const copyBtn = header.querySelector('.btn-copy');
        copyBtn.addEventListener('click', () => {
            copyToClipboard(item.text, copyBtn);
        });

        const tweetBtn = header.querySelector('.btn-tweet');
        tweetBtn.addEventListener('click', () => {
            shareTweet(date, item.type, item.text, link);
        });

        return card;
    }

    // Copy to clipboard helper
    function copyToClipboard(text, buttonElement) {
        navigator.clipboard.writeText(text).then(() => {
            const originalHTML = buttonElement.innerHTML;
            buttonElement.innerHTML = `
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="20 6 9 17 4 12"/>
                </svg>
            `;
            buttonElement.style.color = '#10b981';
            buttonElement.style.borderColor = 'rgba(16, 185, 129, 0.4)';
            
            setTimeout(() => {
                buttonElement.innerHTML = originalHTML;
                buttonElement.style.color = '';
                buttonElement.style.borderColor = '';
            }, 1500);
        }).catch(err => {
            console.error('Copy failed:', err);
        });
    }

    // Tweet construct and redirect helper
    function shareTweet(date, type, text, url) {
        const hashTags = "#BigQuery #GoogleCloud";
        const urlLength = 23; // Twitter counts any link as 23 characters
        
        const prefix = `BigQuery ${date} | ${type}: `;
        const suffix = ` ${hashTags}`;
        
        // Character Budget: 280 total - prefix length - suffix length - URL budget - ellipsis space
        const maxTextLen = 280 - prefix.length - suffix.length - urlLength - 4;
        
        let tweetText = text;
        if (tweetText.length > maxTextLen) {
            tweetText = tweetText.substring(0, maxTextLen - 3) + "...";
        }
        
        const fullTweet = `${prefix}${tweetText}${suffix} ${url}`;
        const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(fullTweet)}`;
        window.open(tweetUrl, '_blank');
    }

    // Filter chip click events
    filterChips.addEventListener('click', (e) => {
        if (e.target.classList.contains('chip')) {
            // Deactivate active chip
            filterChips.querySelector('.chip.active').classList.remove('active');
            
            // Activate new chip
            e.target.classList.add('active');
            activeFilter = e.target.dataset.type;
            
            renderTimeline();
        }
    });

    // Search input event
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.trim().toLowerCase();
        
        // Show/hide clear button
        if (searchQuery) {
            clearSearchBtn.style.display = 'block';
        } else {
            clearSearchBtn.style.display = 'none';
        }
        
        renderTimeline();
    });

    // Clear search button event
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        renderTimeline();
    });

    // Refresh buttons events
    refreshBtn.addEventListener('click', () => fetchReleases(true));
    retryBtn.addEventListener('click', () => fetchReleases(true));

    // Initial load
    fetchReleases();
});
