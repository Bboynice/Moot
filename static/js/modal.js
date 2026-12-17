"use strict"
document.addEventListener('DOMContentLoaded', () => {

  document.querySelectorAll('.modal-close-button, #modal-close-button').forEach(closeBtn => {
    closeBtn.addEventListener('click', () => {
      const parentModalBlock = closeBtn.closest('dialog');
      if(parentModalBlock) parentModalBlock.close();
    });
  });

  const topicModal = document.getElementById('topic-modal');
  if(topicModal){
    const openTopic = document .querySelectorAll('.add-topic-button');
    openTopic.forEach(btn => {
      btn.addEventListener('click', (e) => {
        if(document.body.dataset.loggedIn !== 'true'){
          e.preventDefault();
          document.getElementById('auth-modal').showModal();
          window.showPopup('Please log in to post a topic!', 'error');
          window.pendingAction = () => btn.click();
          return;
        }
        topicModal.showModal();
      });
    });
    const topicForm = topicModal.querySelector('form');
    topicForm.addEventListener('submit', async(e)=>{
      e.preventDefault();
      const input = topicForm.querySelector('input[name="topic_name"]');
      const submitButton = topicForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      try{
        const res = await fetch('/topic/create', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({topic_name: input.value})
        });

        const result = await res.json();
        if(result.success){
          const container = document.getElementById('topic-list-container');
          if(container){
            container.insertAdjacentHTML('afterbegin', renderTopicCard(result.topic));
          }
          const loadMore = document.getElementById('load-more-topics-button');
          if(loadMore){
            loadMore.dataset.offset = parseInt(loadMore.dataset.offset) + 1;
          }
          input.value = '';
          topicModal.close();
          window.showPopup('Topic created!', 'success');
        } else{
          window.showPopup(result.error || 'Could not create topic!', 'error');
        }
      } catch(err){
        window.showPopup('Error, topic not created!', 'error');
      } finally{
        submitButton.disabled = false;
      }
    });
  }

  const claimModal = document.getElementById('claim-modal');
  if(claimModal){
    const relationSelect = document.getElementById('claim-relation-select');
    const targetClaimSelect = document.getElementById('target-claim-select');
    const selectedRelationsList = document.getElementById('selected-relations-list');

    function clearAllRelations(){
      if(selectedRelationsList) selectedRelationsList.innerHTML = '';
      if (targetClaimSelect){
        targetClaimSelect.value = '';
        Array.from(targetClaimSelect.options).forEach(opt => {
          opt.disabled = false;
          opt.hidden = false;
        });
      }
    }

    function addRelation(claimId, relType){
      if (!claimId || !relType || !targetClaimSelect || !selectedRelationsList) return;
      const option = targetClaimSelect.querySelector(`option[value="${claimId}"]`);
      if (!option || option.disabled) return;

      option.disabled = true;
      option.hidden = true;
      targetClaimSelect.value = '';

      const claimPreview = option.dataset.claimText || `Claim #${claimId}`;
      const tag = document.createElement('div');
      tag.className = `relation-tag chosen-relations type-${relType.toLowerCase()}`;
      tag.innerHTML = ` 
        <span><strong>${escapeHtml(relType)}:</strong> ${escapeHtml(claimPreview)}</span>
        <input type="hidden" name="target_claim_ids" value="${claimId}">
        <input type="hidden" name="rel_types" value="${escapeHtml(relType)}">
        <button type="button" class="remove-relation-btn" aria-label="Remove relation"></button>
      `;

      tag.querySelector('.remove-relation-btn').addEventListener('click', () => {
        option.disabled = false;
        option.hidden = false;
        tag.remove();
      });
      selectedRelationsList.appendChild(tag);
    }

    if(relationSelect && targetClaimSelect){
      relationSelect.addEventListener('change', () =>{
        if(relationSelect.value === ""){
          targetClaimSelect.style.display = 'none';
          clearAllRelations();
        } else {
          targetClaimSelect.style.display = 'block';
        }
      });

      targetClaimSelect.addEventListener('change', () => {
        const chosenClaimId = targetClaimSelect.value;
        const currentRelType = relationSelect.value;
        if(chosenClaimId && currentRelType){
          addRelation(chosenClaimId, currentRelType);
        }
      });
    }

    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.open-claim-modal, .open-claim-button');
      if (!btn) return;

      if(document.body.dataset.loggedIn != 'true'){
        e.preventDefault();
        document.getElementById('auth-modal').showModal();
        window.showPopup('Please log in to post a claim!', 'error');
        window.pendingAction = () => btn.click();
        return;
      }

      clearAllRelations();
      const presetRelation = btn.dataset.relationType || "";
      const presetTargetId = btn.dataset.targetClaimId || "";

      if(relationSelect) relationSelect.value = presetRelation;

      if(presetRelation && targetClaimSelect){
        targetClaimSelect.style.display = 'block';
        if(presetTargetId){
          addRelation(presetTargetId, presetRelation);
        }
      } else if(targetClaimSelect){
        targetClaimSelect.style.display = 'none';
      }
      claimModal.showModal();
    });
  }


  const threadModal = document.getElementById('thread-modal');
  const contentDiv = document.getElementById('modal-thread-content');
  
  if(threadModal && contentDiv) {
    
  
  
    async function fetchAndOpenThread(claimId, defaultRel = "Supporting Argument", focusReplyId = null, openComposer = false){
      threadModal.showModal();  

      document.getElementById('modal-header').innerHTML = 'Loading claim...'
      contentDiv.innerHTML = '<p>Loading thread...</p>';

      try{
        const response = await fetch(`/api/thread/${claimId}`);
        const data = await response.json();
        if(!response.ok){
          document.getElementById('modal-header').innerHTML = '';
          contentDiv.innerHTML = `<p>${escapeHtml(data.error || 'Error loading thread.')}</p>`;
          return;
        }

        const mainClaim = data.main_claim;
        const replies = data.replies;
        document.getElementById('modal-header').innerHTML = `
          <div id="modal-main-claim-info">
            <div class="main-claim-display">
              <div class="message-text">${escapeHtml(mainClaim.text)}</div>
              <div class="message-meta">
                <span>@${escapeHtml(mainClaim.author)}</span>
                <span>${mainClaim.date}</span>
              </div>
            </div>
          </div>
        `
        

        const replyNodes = replies.map(reply => ({
          ...reply, 
          children: []
        }));

        const repliesMap = new Map(
          replyNodes.map(reply => [reply.id, reply])
        );
        const rootReplies = [];

        replyNodes.forEach(reply => {
          const parent = reply.parent_id == null
            ? null
            : repliesMap.get(reply.parent_id);
          if(parent && parent !== reply){
            parent.children.push(reply);
          } else{
            rootReplies.push(reply);
          }
        });

        const badgeTypes = {
          'Supporting Argument': 'badge-supporting',
          'Clarification': 'badge-clarification',
          'Counterargument': 'badge-counterargument',

          'Evidence': 'badge-evidence', 
          'Support': 'badge-support',
          'Rebuttal': 'badge-rebuttal'
        }

        function renderReplyTree(nodes, depth = 0, parentAuthor = null){
          return nodes.map(reply => {
            
            const badgeType = badgeTypes[reply.relation_type] || 'badge-default';
            return `
            <div class="reply-node" id="reply-${reply.id}">
              <div class="thread-message">
              ${depth >= 5 ? `<p class="replying-to"> replying to @${escapeHtml(parentAuthor)}</p>` : ''}
              <div class="message-content">
                  <div class="message-text">${escapeHtml(reply.text)}</div>
                  <div class="message-badge ${badgeType}">${escapeHtml(reply.relation_type)}</div>
                </div>
                <div class="message-metadata">
                  <p class="meta-line"><span>@${escapeHtml(reply.author)}</span><span>${escapeHtml(reply.date)}</span></p>
                  <button type="button" class="nested-reply-button" data-reply-id="${reply.id}" data-author="${escapeHtml(reply.author)}" title="Reply to the message.">
                    <svg width="1em" height="1em" aria-hidden="true">
                      <use href="/static/assets/vectors/icons.svg#icon-reply"></use>
                    </svg>
                  </button>
                </div> 
              </div>

              ${reply.children.length > 0 ? `
                <div class="reply-children${depth >= 4 ? ' no-indent' : ''}">
                  ${renderReplyTree(reply.children, depth+1, reply.author)}
                </div>
                ` : ''}
            </div>
            `;
          }).join('');
        }

        const repliesHtml = renderReplyTree(rootReplies);
        
        const columnMap = {
          'Supporting Argument': document.querySelector('.column-support'),
          'Clarification': document.querySelector('.column-clarification'),
          'Counterargument': document.querySelector('.column-counter'),
        };
        Object.values(columnMap).forEach(col => {
          if (col){
            col.querySelectorAll('.message-card').forEach(card => card.remove());
          }
        });

        function countNestedReplies(node){
          return node.children.reduce((total, child) => total + 1 + countNestedReplies(child), 0);
        }
        rootReplies.forEach(reply => {
          const targetCol = columnMap[reply.relation_type];
          if(!targetCol) return;

          const replyCount = countNestedReplies(reply);
          const replyLabel = replyCount === 1 ? '1 reply' : `${replyCount} replies`;

          const cardHtml = `
            <article class="message-card">
              <p>${escapeHtml(reply.text)}</p>
              <div class="message-meta"><span class="author">@${escapeHtml(reply.author)}</span><span class="date">${escapeHtml(reply.date)}</span></div>
              <div class="meesage-reply">
                <button type="button" class="reply-counter" title="View Replies" data-claim-id="${claimId}" data-reply-id="${reply.id}">
                  <svg width="1em" height="1em" aria-hidden="true">
                    <use href="/static/assets/vectors/icons.svg#icon-message"></use>
                  </svg>
                  ${replyLabel}
                </button>
                <button type="button" class="reply-button" title="Reply to the message." data-claim-id="${claimId}" data-reply-id="${reply.id}">
                  <svg width="1em" height="1em" aria-hidden="true">
                    <use href="/static/assets/vectors/icons.svg#icon-reply"></use>
                  </svg>
                </button>
              </div>
            </article>
          `;
          targetCol.insertAdjacentHTML('beforeend', cardHtml);
        });

        const pageNoReplies = document.querySelector('.claim-container > .no-replies');
        if (pageNoReplies && rootReplies.length > 0){
          pageNoReplies.remove();
        }

        contentDiv.innerHTML = `
          <div id="top-composer-container">
            <div class="thread-composer" id="thread-composer">
              <div id="replying-indicator" style="display: none; justify-content: space-between; align-items: center; width: 100%; margin-bottom: 5px;">
                <p style="margin: 0;">Replying to <strong id="replying-to-username"></strong></p>
                <button type="button" id="cancel-nested-reply" aria-label="Cancel reply"></button>
              </div>
              <label for="reply-type-select" class="visually-hidden">Reply type</label>
              <select id="reply-type-select" class="composer-dropdown">
                <option value="Supporting Argument">Supporting Argument</option>
                <option value="Clarification">Clarification</option>
                <option value="Counterargument">Counterargument</option>
              </select>
              <label for="reply-textarea" class="visually-hidden">Your Reply</label>
              <textarea id="reply-textarea" class="composer-textarea" placeholder="Add a reply." maxlength="1000"></textarea>
              <button id="post-reply-button" class="composer-button">Post Reply</button>
            </div>
          </div>
          <div class="thread-replies-container">
            ${replies.length > 0 
              ? `<div class="reply-tree">${repliesHtml}</div>` 
              : '<p class="no-replies">No replies yet</p>'}
          </div>
        `;

        
        const topComposerContainer = document.getElementById('top-composer-container');
        const composerDiv = document.getElementById('thread-composer');
        const selectElement = document.getElementById('reply-type-select');
        const postButton = document.getElementById('post-reply-button');
        const replyTextarea = document.getElementById('reply-textarea');
        const cancelButton = document.getElementById('cancel-nested-reply');
        const replyingToIndicator = document.getElementById('replying-indicator');
        const replyingToUsername = document.getElementById('replying-to-username');

        let currentParentReplyId = null; 

        if(selectElement && defaultRel){
          selectElement.value = defaultRel;
        }

        if(replyTextarea){
          replyTextarea.addEventListener('focus', (e) =>{
            if(document.body.dataset.loggedIn !== 'true'){
              e.target.blur();
              document.getElementById('auth-modal').showModal();
              window.showPopup('Please log in to post a reply!', 'error');
              window.pendingAction = () => replyTextarea.focus();
              
            }
          });
        }


        contentDiv.querySelectorAll('.nested-reply-button').forEach(btn =>{
          btn.addEventListener('click', (e) =>{
            e.preventDefault();
            const targetButton = e.target.closest('.nested-reply-button');
            const replyNode = targetButton.closest('.reply-node');
            const threadMessage = replyNode.querySelector('.thread-message');

            currentParentReplyId = targetButton.dataset.replyId;

            threadMessage.insertAdjacentElement('afterend', composerDiv);
            replyingToIndicator.style.display = 'flex';
            replyingToUsername.innerText = targetButton.dataset.author;

            selectElement.innerHTML = `
              <option value="Evidence">Evidence</option>
              <option value="Support">Support</option>
              <option value="Rebuttal">Rebuttal</option>
            `;
            replyTextarea.focus();
          });

        });

        if(cancelButton){
          cancelButton.addEventListener('click', (e) => {
            e.preventDefault();
            currentParentReplyId = null;
            topComposerContainer.appendChild(composerDiv);
            replyingToIndicator.style.display = 'none';
            selectElement.innerHTML = `
              <option value="Supporting Argument">Supporting Argument</option>
              <option value="Clarification">Clarification</option>
              <option value="Counterargument">Counterargument</option>
            `;

            if(defaultRel) selectElement.value = defaultRel;
          });
        }
        if(postButton && replyTextarea && selectElement){
          postButton.addEventListener('click', async () => {
            if(document.body.dataset.loggedIn !== 'true'){
              document.getElementById('auth-modal').showModal();
              window.showPopup('Please log in to post a reply!', 'error');
              window.pendingAction = () => replyTextarea.focus();
              return;
            }
            const text = replyTextarea.value.trim();
            const relationType = selectElement.value;
            if (!text) return;
            if(postButton.disabled) return;
            postButton.disabled = true;
            postButton.innerText = 'Posting...';

            try {
              const res = await fetch('/api/reply/create', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                  claim_id: claimId,
                  parent_reply_id: currentParentReplyId,
                  text: text,
                  relation_type: relationType
                })
              });

              const result = await res.json();
              if(res.ok && result.success){
                window.showPopup('Reply created!', 'success');
                await fetchAndOpenThread(claimId, currentParentReplyId ? null : relationType);
              } else{
                window.showPopup(result.error || 'You must be logged in to post a reply!', 'error');
              }
            } catch(err){
              window.showPopup('Failed to create a reply.', 'error')
            } finally{
              postButton.disabled = false;
              postButton.innerText = 'Post Reply';
            }
          });
        }
        if(focusReplyId){
          const focusNode = document.getElementById(`reply-${focusReplyId}`);
          if(focusNode){
            requestAnimationFrame(()=>{
              focusNode.querySelector('.thread-message').scrollIntoView({behavior: 'smooth', block: 'center'});
              focusNode.classList.add('is-focused');  
              setTimeout(() => focusNode.classList.remove('is-focused'), 2000);
              if(openComposer){
                focusNode.querySelector('.nested-reply-button').click();
              }
            });
          }
        }

      } catch(error){
        console.error("Failed to load thread", error);
        contentDiv.innerHTML = '<p>Error loading thread.</p>';
      }
    }

    document.addEventListener('click', (e) => {
      const addButton = e.target.closest('.add-button');
      if(addButton){
        const claimId = addButton.dataset.targetId;
        const defaultRel = addButton.dataset.defaultRel;
        fetchAndOpenThread(claimId, defaultRel);
        return;
      }
        
      const readButton = e.target.closest('.reply-counter');
      if(readButton){
        const claimId = readButton.dataset.claimId;
        fetchAndOpenThread(claimId, undefined, readButton.dataset.replyId);
        return;
      }

      const writeButton = e.target.closest('.reply-button');
      if(writeButton){
        const claimId = writeButton.dataset.claimId;
        fetchAndOpenThread(claimId, undefined, writeButton.dataset.replyId, true);
        return;
      }
    })

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('open_thread') === 'true'){
      const pathParts = window.location.pathname.split('/');
      const claimIdFromUrl = pathParts[pathParts.length - 1];
      if(claimIdFromUrl && !isNaN(claimIdFromUrl)){
        fetchAndOpenThread(claimIdFromUrl);
      }

    }
    
  }

});