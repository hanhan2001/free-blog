import { visit } from 'unist-util-visit';

export function remarkTocDetector() {
  return (tree, file) => {
    let hasToc = false;

    // 遍历 AST 查找 [TOC] 或 ## toc
    visit(tree, (node, index, parent) => {
      if (hasToc) return; // 只需要找到一次

      // 检查段落中的 [TOC]
      if (node.type === 'paragraph' && node.children.length === 1 && node.children[0].type === 'text') {
        const text = node.children[0].value.trim();
        if (text === '[TOC]' || text === '[toc]') {
          hasToc = true;
          parent.children.splice(index, 1); // 移除节点
          return;
        }
      }

      // 检查标题 ## toc (remark-toc 的默认行为)
      if (node.type === 'heading' && node.children.length === 1 && node.children[0].type === 'text') {
        const text = node.children[0].value.trim().toLowerCase();
        if (text === 'toc') {
          hasToc = true;
          parent.children.splice(index, 1); // 移除节点
          return;
        }
      }
    });

    // 将结果注入到 frontmatter
    file.data.astro.frontmatter.hasToc = hasToc;
  };
}
