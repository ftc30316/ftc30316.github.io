const blogTools = document.querySelector('.blog-tools');
const blogSearch = blogTools.elements.query;
const blogTopics = blogTools.elements.topic;
const blogStatus = blogTools.querySelector('.blog-result-count');
const blogEmpty = document.querySelector('.blog-empty');
const blogPosts = [...document.querySelectorAll('.blog-post')].map(post => ({
  post,
  topics: [...post.querySelectorAll('.blog-tags li')].map(tag => tag.textContent.trim().toLowerCase()),
  text: post.textContent.toLowerCase(),
}));

function filterBlog() {
  const terms = blogSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const topic = blogTopics.value;
  let count = 0;

  for (const {post, topics, text} of blogPosts) {
    const matches = (topic === 'all' || topics.includes(topic)) && terms.every(term => text.includes(term));
    post.hidden = !matches;
    if (matches) count++;
  }

  blogStatus.textContent = count === 1 ? '1 post' : `${count} posts`;
  blogEmpty.hidden = count !== 0;
}

blogTools.addEventListener('input', filterBlog);
blogTools.addEventListener('submit', event => event.preventDefault());
blogEmpty.querySelector('.blog-clear').addEventListener('click', () => {
  blogTools.reset();
  blogSearch.focus();
  filterBlog();
});
blogTools.hidden = false;
filterBlog();
