'use strict';

const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const startMarker = '<!-- handbook:start -->';
const endMarker = '<!-- handbook:end -->';

function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Keep this small Markdown subset predictable. Never interpret author text as HTML.
function renderBlock(block) {
  if (!block.startsWith('|')) {
    if (block.includes('\n')) throw Error('Use one paragraph per line: ' + block);
    return '<p>' + escapeText(block) + '</p>';
  }
  const rows = block.split('\n').map(line => {
    const cells = line.split('|');
    if (cells.length !== 4 || cells[0] || cells[3]) throw Error('Expected two columns: ' + line);
    return cells.slice(1, 3).map(cell => escapeText(cell.trim()));
  });
  const [headings, divider, ...body] = rows;
  if (!body.length || !divider.every(cell => /^-{3,}$/.test(cell))) throw Error('Invalid decision table');
  const header = headings.map(title => '<th scope="col">' + title + '</th>').join('');
  const content = body.map(([condition, result]) =>
    '<tr><th scope="row">' + condition + '</th><td>' + result + '</td></tr>').join('\n');
  return '<table><thead><tr>' + header + '</tr></thead><tbody>\n' + content + '\n</tbody></table>';
}

function renderHandbook(markdown) {
  const [title, ...sections] = markdown.trim().replaceAll('\r\n', '\n').split(/^## /m);
  if (!/^# .+$/.test(title.trim()) || !sections.length) throw Error('Missing handbook title or sections');
  const ids = new Set();
  return sections.map(section => {
    const [heading, ...articles] = section.trim().split(/^### /m);
    if (!articles.length || heading.trim().includes('\n')) throw Error('Invalid section: ' + heading);
    const entries = articles.map(article => {
      const [headline, ...blocks] = article.trim().split(/\n\n+/);
      const match = /^((?:BR-\d{3}|FAQ-\d{2}|LOG-\d{2})) · (.+)$/.exec(headline);
      if (!match || !blocks.length || ids.has(match[1])) throw Error('Invalid or duplicate article: ' + headline);
      const [, id, question] = match;
      ids.add(id);
      return [
        '<details id="help-' + id + '">',
        '<summary><span>' + escapeText(question) + '</span><small>' + id + '</small></summary>',
        ...blocks.map(renderBlock),
        '</details>'
      ].join('\n');
    });
    return ['<section>', '<h3>' + escapeText(heading.trim()) + '</h3>', ...entries, '</section>'].join('\n');
  }).join('\n');
}

function syncHandbook(html, markdown) {
  const before = html.split(startMarker);
  const after = html.split(endMarker);
  if (before.length !== 2 || after.length !== 2 || !before[1].includes(endMarker)) throw Error('Invalid markers');
  return [before[0] + startMarker, renderHandbook(markdown), endMarker + after[1]].join('\n');
}

if (require.main === module) {
  const file = path.join(root, 'index.html');
  const markdown = fs.readFileSync(path.join(root, 'FEATURES.md'), 'utf8');
  fs.writeFileSync(file, syncHandbook(fs.readFileSync(file, 'utf8'), markdown));
}
module.exports = {renderHandbook, syncHandbook};
