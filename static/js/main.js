document.addEventListener('DOMContentLoaded', () => {
  const topicsContainer = document.getElementById('topic-list-container');
  const searchForm = document.querySelector('.topic-search-form');
  const searchInput = document.getElementById('topic-search-input');

  function getCurrentQuery() {
    return searchInput ? searchInput.value.trim() : '';
  }

  function updateLoadMoreTopicsVisibility(hasMore, nextOffset) {
    let loadMoreBtn = document.getElementById('load-more-topics-button');
    let container = loadMoreBtn ? loadMoreBtn.closest('.load-more-container') : null;

    if (!hasMore) {
      if (container) container.style.display = 'none';
      return;
    }

    if (!loadMoreBtn && topicsContainer) {
      container = document.createElement('div');
      container.className = 'load-more-container';
      container.innerHTML = '<button id="load-more-topics-button" class="load-more-button" data-offset="12">Load More Topics</button>';
      topicsContainer.insertAdjacentElement('afterend', container);
      loadMoreBtn = container.querySelector('#load-more-topics-button');
    }

    if (container && loadMoreBtn) {
      container.style.display = '';
      loadMoreBtn.style.display = '';
      loadMoreBtn.dataset.offset = nextOffset;
      loadMoreBtn.innerHTML = 'Load More Topics';
    }
  }

  async function runTopicSearch() {
    if (!topicsContainer) return;
    const q = getCurrentQuery();
    const url = new URL(window.location.href);
    if (q) url.searchParams.set('q', q);
    else url.searchParams.delete('q');
    window.history.replaceState({}, '', url);

    const apiUrl = q ? `/api/topics?offset=0&q=${encodeURIComponent(q)}` : '/api/topics?offset=0';
    try {
      const response = await fetch(apiUrl);
      const newTopics = (await response.json()).topics;
      if (newTopics.length > 0) {
        topicsContainer.innerHTML = newTopics.map(renderTopicCard).join('');
      } else {
        topicsContainer.innerHTML = '<p>No topics match your search.</p>';
      }
      updateLoadMoreTopicsVisibility(newTopics.length === 12, 12);
    } catch (error) {
      console.error("Error searching topics.", error);
    }
  }

  if (searchForm && searchInput && topicsContainer) {
    let searchTimer = null;
    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      clearTimeout(searchTimer);
      runTopicSearch();
    });
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runTopicSearch, 250);
    });
  }

  if(topicsContainer){
    document.addEventListener('click', async(e) => {
      const loadMoreBtn = e.target.closest('#load-more-topics-button');
      if(!loadMoreBtn) return;
      if(loadMoreBtn.disabled) return;
      loadMoreBtn.disabled = true;
      let currentOffset = parseInt(loadMoreBtn.dataset.offset);
      const q = getCurrentQuery();
      loadMoreBtn.innerText = "Loading...";

      try{
        const apiUrl = q
          ? `/api/topics?offset=${currentOffset}&q=${encodeURIComponent(q)}`
          : `/api/topics?offset=${currentOffset}`;
        const response = await fetch(apiUrl);
        const newTopics = (await response.json()).topics;

        const newHtml = newTopics.map(renderTopicCard).join('');

        topicsContainer.insertAdjacentHTML('beforeend', newHtml);

        loadMoreBtn.dataset.offset = currentOffset + 12;
        loadMoreBtn.innerHTML = "Load More Topics";

        if(newTopics.length < 12){
          loadMoreBtn.style.display = 'none';
        }
      } catch (error){
        console.error("Error loading more topics.", error);
        loadMoreBtn.innerText = "Error loading topics.";
      } finally{
        loadMoreBtn.disabled = false;
      }
    });
  }


  const loadMoreClaimsBtn = document.getElementById('load-more-claims-button');
  const claimsContainer = document.getElementById('claims-list-container');

  if(loadMoreClaimsBtn && claimsContainer){
    loadMoreClaimsBtn.addEventListener('click', async() => {
      if(loadMoreClaimsBtn.disabled) return;
      loadMoreClaimsBtn.disabled = true;

      let currentOffset = parseInt(loadMoreClaimsBtn.dataset.offset);
      let topicId = loadMoreClaimsBtn.dataset.topicId;
      loadMoreClaimsBtn.innerText = "Loading...";

      try{
        const response = await fetch(`/api/claims?topic_id=${topicId}&offset=${currentOffset}`);
        const newClaims = (await response.json()).claims;

        const newHtml = newClaims.map(claim => {
          const subclaimsHtml = claim.related_claims.map(rel => `
            <div class="subclaim-card type-${ rel.claimRelType.toLowerCase() }">
              <h2 class="card-title"><span class="relation-badge">${ rel.claimRelType }:</span><a href="/claim/${rel.claimID}">${escapeHtml(rel.text)}</a></h2>
              <div class="card-meta">
                <div class="meta-container">
                  <p>Posted by: @${escapeHtml(rel.userName)}</p>
                  <p>${rel.formatted_date}</p>
                </div>
              </div>
            </div>
            
          `).join('');
          return `
            <div class="mainclaim-card">
              <h2 class="card-title"><a href="/claim/${claim.claimID}">${escapeHtml (claim. text)}</a></h2>
              <div class="card-meta">
                <div class="meta-container">
                  <p>Posted by: @${escapeHtml(claim.userName)}</p>
                  <p>${claim.formatted_date}</p>
                </div>
                <button type="button" class="meta-button open-claim-modal" title="Add an opposed claim" data-relation-type="Opposed" data-target-claim-id="${ claim.claimID }">
                  <svg width="1em" height="1em" aria-hidden="true">
                    <use href="/static/assets/vectors/icons.svg#icon-opposed"></use>
                  </svg>
                </button>
                <button type="button" class="meta-button open-claim-modal" title="Add an equivalent claim" data-relation-type="Equivalent" data-target-claim-id="${ claim.claimID }">
                  <svg width="1em" height="1em" aria-hidden="true">
                    <use href="/static/assets/vectors/icons.svg#icon-equivalent"></use>
                  </svg>
                </button>
                <a class="meta-button" title="View a claim" aria-label="View claim" href="/claim/${claim.claimID}">
                  <svg width="1em" height="1em">
                    <use href="/static/assets/vectors/icons.svg#icon-stack"></use>
                  </svg>
                </a>
              </div>
            </div>
            ${claim.related_claims.length > 0 ? `
            <div class="subclaim-container">
              ${subclaimsHtml}
            </div>` : ''}
          `;

          
        }).join('');

        claimsContainer.insertAdjacentHTML('beforeend', newHtml);

        loadMoreClaimsBtn.dataset.offset = currentOffset + 5;
        loadMoreClaimsBtn.innerHTML = "Load More Claims";

        if(newClaims.length < 5){
          loadMoreClaimsBtn.style.display = 'none';
        }
      } catch (error){
        console.error("Error loading more claims.", error);
        loadMoreClaimsBtn.innerText = "Error loading claims.";
      } finally{
        loadMoreClaimsBtn.disabled = false;
      }
    });
  }
});