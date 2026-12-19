'use strict';

function initializeHandbook() {
  const dialog = document.getElementById('handbook');
  const search = document.getElementById('handbook-search');
  const chapters = document.getElementById('handbook-section');
  const reset = document.getElementById('handbook-reset');
  const results = document.getElementById('handbook-results');

  function normalize(value) {
    return value.toLowerCase().replaceAll('ß', 'ss').replace(/([aou])e/g, '$1')
      .normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim();
  }

  const sections = Array.from(results.querySelectorAll('section'), section => {
    const title = section.querySelector('h3').textContent;
    chapters.add(new Option(title, title));
    const entries = Array.from(section.querySelectorAll('details'), element => {
      const text = Array.from(element.querySelectorAll('span, small, p, th, td'), node => node.textContent);
      return {element, keywords: normalize([title, ...text].join(' '))};
    });
    return {section, title, entries};
  });

  function filterHandbook() {
    const words = normalize(search.value).split(' ').filter(Boolean);
    const identifier = search.value.trim().toUpperCase();
    const directLookup = /^(BR-\d{3}|FAQ-\d{2}|LOG-\d{2})$/.test(identifier);
    const matches = [];
    for (const {section, title, entries} of sections) {
      const inChapter = !chapters.value || chapters.value === title;
      let visible = false;
      for (const {element, keywords} of entries) {
        const match = inChapter && (directLookup
          ? element.id === 'help-' + identifier
          : words.every(word => keywords.includes(word)));
        element.hidden = !match;
        element.open = false;
        if (match) {
          visible = true;
          matches.push(element);
        }
      }
      section.hidden = !visible;
    }
    if (words.length && matches.length === 1) matches[0].open = true;
    document.getElementById('handbook-count').textContent = matches.length === 1 ? '1 Beitrag' : matches.length + ' Beiträge';
    document.getElementById('handbook-empty').hidden = matches.length !== 0;
    reset.hidden = !search.value && !chapters.value;
    results.scrollTop = 0;
  }

  search.addEventListener('input', filterHandbook);
  chapters.addEventListener('change', filterHandbook);
  reset.addEventListener('click', () => {
    search.value = '';
    chapters.value = '';
    filterHandbook();
    search.focus();
  });
  document.addEventListener('click', event => {
    const button = event.target.closest('#open-handbook, [data-help]');
    if (!button) return;
    search.value = button.dataset.help ?? '';
    chapters.value = '';
    openManagedDialog(dialog);
    filterHandbook();
  });
  document.getElementById('close-handbook').addEventListener('click', () => dialog.close());
}

initializeHandbook();
