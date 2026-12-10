const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const catalogPath = 'src/components/projects/projects.json';
const projects = JSON.parse(readFileSync(resolve(root, catalogPath), 'utf8'));
const check = process.argv.includes('--check');

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

function escapeHTML(value) {
    return value.replace(/[&<>"]/g, character => entities[character]);
}

function renderCard(project, headingTag, indent) {
    const name = escapeHTML(project.name);
    const context = escapeHTML([project.context, project.origin].filter(Boolean).join(' · '));
    const description = escapeHTML(project.desc);
    const image = escapeHTML(project.image);
    const viewLabel = project.viewLabel || 'View';
    const viewIcon = viewLabel === 'Write-up' ? 'fa-book' : 'fa-eye';
    const links = [
        [project.links.view, viewLabel, viewIcon, viewLabel === 'View' ? 'View project' : viewLabel],
        [project.links.code, 'Code', 'fa-code', 'Source code']
    ].flatMap(([destination, label, icon, accessibleLabel]) => {
        const href = destination?.trim();
        if (!href) return [];
        if (!/^(?:\/(?![\\/])|https?:\/\/[^/])/i.test(href)) {
            throw new Error(`Invalid project link for ${project.name}: ${href}`);
        }
        const iconHTML = `<i class="fas ${icon}" aria-hidden="true"></i> `;
        return [`      <a href="${escapeHTML(href)}" aria-label="${escapeHTML(accessibleLabel)} — ${name}">${iconHTML}${escapeHTML(label)}</a>`];
    });

    return [
        '<article class="project-card">',
        `  <img src="/assets/projects/tiles/${image}.png" alt="" loading="lazy">`,
        '  <div class="project-card-content">',
        '    <div class="project-card-heading">',
        `      <${headingTag}>${name}</${headingTag}>`,
        `      <p class="project-card-context">${context}</p>`,
        '    </div>',
        `    <p class="project-card-description">${description}</p>`,
        '    <div class="project-card-actions">',
        ...links,
        '    </div>',
        '  </div>',
        '</article>'
    ].map(line => indent + line).join('\n');
}

function renderGroup(page, placement, headingTag) {
    const begin = `<!-- BEGIN GENERATED PROJECTS: ${placement} -->`;
    const end = `<!-- END GENERATED PROJECTS: ${placement} -->`;
    const start = page.indexOf(begin);
    const finish = page.indexOf(end, start + begin.length);
    if (start < 0 || finish < 0) throw new Error(`Missing project markers for ${placement}`);

    const indent = page.slice(page.lastIndexOf('\n', start) + 1, start);
    const compare = placement === 'other'
        ? (first, second) => (second.projectDate ?? '').localeCompare(first.projectDate ?? '')
        : (first, second) => first.displayOrder - second.displayOrder;
    const cards = projects.filter(project => project.placement === placement)
        .sort(compare)
        .map(project => renderCard(project, headingTag, indent));
    return page.slice(0, start + begin.length) + '\n' + cards.join('\n') + '\n' + indent + page.slice(finish);
}

const pages = [
    { path: 'index.html', groups: [['featured', 'h3']] },
    { path: 'src/components/projects/index.html', groups: [['featured', 'h2'], ['other', 'h3']] }
];

const updates = pages.map(({ path, groups }) => {
    const filename = resolve(root, path);
    const original = readFileSync(filename, 'utf8');
    const html = groups.reduce((page, [placement, headingTag]) => renderGroup(page, placement, headingTag),
        original.replaceAll('\r\n', '\n'));
    const rendered = original.includes('\r\n') ? html.replaceAll('\n', '\r\n') : html;
    return { path, filename, original, rendered };
});

for (const { path, filename, original, rendered } of updates) {
    if (original === rendered) continue;
    if (check) {
        console.error(`${path} is out of date. Run npm run projects:render.`);
        process.exitCode = 1;
    } else {
        writeFileSync(filename, rendered);
    }
}
