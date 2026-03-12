import { visit } from 'unist-util-visit';

function toSlug(text) {
  return text
    .toLowerCase()
    .replace(/[\s\u3000]+/g, '-')
    .replace(/[^\w\-\u4e00-\u9fff]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function remarkWikiLink() {
  return (tree) => {
    visit(tree, 'text', (node, index, parent) => {
      const wikiLinkRegex = /\[\[([^\]]+)\]\]/g;
      const text = node.value;
      
      if (!wikiLinkRegex.test(text)) return;

      const children = [];
      let lastIndex = 0;
      let match;

      wikiLinkRegex.lastIndex = 0;
      
      while ((match = wikiLinkRegex.exec(text)) !== null) {
        if (match.index > lastIndex) {
          children.push({
            type: 'text',
            value: text.slice(lastIndex, match.index)
          });
        }

        const linkText = match[1];
        const slug = toSlug(linkText);
        
        children.push({
          type: 'link',
          url: `/blog/${slug}`,
          title: null,
          children: [{ type: 'text', value: linkText }],
          data: { hProperties: { className: ['wiki-link'] } }
        });

        lastIndex = wikiLinkRegex.lastIndex;
      }

      if (lastIndex < text.length) {
        children.push({
          type: 'text',
          value: text.slice(lastIndex)
        });
      }

      if (children.length > 0) {
        parent.children.splice(index, 1, ...children);
        return index + children.length;
      }
    });
  };
}
