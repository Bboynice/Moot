//escape help function, so the users text cant be run as HTML
const escapeHtml = (value) =>
        String(value ?? '').replace(/[&<>"']/g, char => ({
          '&':'&amp;',
          '<':'&lt;',
          '>':'&gt;',
          '"':'&quot;',
          "'":'&#39;'
        }[char]));

function renderTopicCard(topic){
  return `
    <article class="topic-card">
      <img src="/static/assets/images/default-banner.jpg" alt="" class="card-banner">
      <header class="card-header">
        <h3 class="header-topic">
          <a href="/topic/${topic.topicID}">${escapeHtml(topic.topicName)}</a>
        </h3>
      </header>
      <footer class="card-footer">
        <div class="footer-metadata">
          <p>${escapeHtml(topic.userName)}</p>
          <p>${topic.formatted_date}</p>
        </div>
        <div class="footer-metrics">
          <span>${ topic.claim_text }</span>
        </div>
      </footer>
    </article>
  `;
}